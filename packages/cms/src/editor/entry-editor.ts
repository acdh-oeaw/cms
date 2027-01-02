import type { DeploymentStatus } from "../deployments/types.ts";
import { type Change, getChanges } from "../schema/changes.ts";
import type { AnyCollection, AnySingleton, Config } from "../schema/config.ts";
import { mergeChanges } from "../schema/merge.ts";
import { getPreviewUrl } from "../schema/preview.ts";
import { getLocaleVersion } from "../schema/publish-locale.ts";
import { collectReferences } from "../schema/references.ts";
import { getRestoredData } from "../schema/restore.ts";
import { addSectionIds } from "../schema/section-ids.ts";
import {
	addTranslation,
	getEntryLocales,
	getEntryPath,
	getFieldValue,
	getLocales,
	getPathLocale,
	isTranslatable,
	removeTranslation,
} from "../schema/translations.ts";
import { slugify } from "../shared/slug.ts";
import type { ReviewSummary } from "../summaries.ts";
import {
	type ApiError,
	type ApiResult,
	type EditorTarget,
	type PublishedEntry,
	type ReviewedDraft,
	type SavedDraft,
	createEntryClient,
	loadDeploymentStatus,
} from "./client.ts";
import { createDeploymentTracker } from "./deployment.ts";
import {
	type Issue,
	type IssuesByPath,
	type Path,
	getIn,
	groupIssues,
	setIn,
	toDotPath,
	validate,
} from "./form.ts";
import {
	type MediaEntryData,
	getMediaLabel,
	mediaCollectionName,
} from "../shared/media-collection.ts";
import { type IssueField, getIssueFields } from "./issue-fields.ts";
import type { Option } from "./options.ts";
import { type Store, createStore, memoizeLast } from "./store.ts";

export interface EntryEditorOptions {
	/** Not serialisable, so it must be imported in the browser, instead of being passed from the server. */
	config: Config;
	target: EditorTarget;
	/** The revision `initialData` was read at - of the draft, if there is one. Saves fail if it changed since. */
	revision: string;
	/** Defaults to the default values of the fields, for new entries. */
	initialData?: unknown;
	hasDraft: boolean;
	isPublished: boolean;
	/** `undefined` if the entry is not published. */
	publishedData: unknown;
	referenceOptions: Record<string, Array<Option>>;
	/** Whether the user may publish, and delete published entries - contributors only save drafts. */
	canPublish: boolean;
	/** Whether the storage has earlier versions of entries. */
	hasHistory?: boolean;
	/** Whether the server knows if published changes are on the site, see the `deployments` option of `createCms()`. */
	hasDeployments?: boolean;
	/** Set if someone asked for the draft to be reviewed - and published. */
	review?: ReviewSummary;
	/** Where the "back" link, and deleting, lead. Defaults to the collection's entry list. */
	listUrl?: string;
}

export type EntryAction =
	| "approve"
	| "delete"
	| "discard"
	| "publish"
	| "publish-locale"
	| "request-changes"
	/** Requests a review. */
	| "review"
	| "save"
	| "withdraw-review";

/** What was done. Deleting, and discarding, leave the page instead. */
export type EntryEditorResult = { at: Date } & (
	| { action: "publish-locale"; locale: string }
	| { action: "approve" | "publish" | "request-changes" | "review" | "withdraw-review" }
	| {
			action: "save";
			/** Whether the draft cannot be published yet. */
			isIncomplete: boolean;
			/** Whether it includes changes someone else made in the meantime. */
			isMerged: boolean;
	  }
);

export type EntryEditorError =
	| ApiError
	/** See `issues`. The entry can still be published in only one language, if there is a `publishableLocale`. */
	| { code: "invalid-fields"; publishableLocale?: string }
	/** The draft was saved, but includes changes of someone else, which should be checked before the review. */
	| { code: "merged-before-review" }
	/** New entries need an id, which is derived from the title. */
	| { code: "missing-id" }
	/** Without a connection. */
	| { code: "network" };

export type EntryEditorStatus =
	| { type: "busy"; action: EntryAction }
	| { type: "done"; result: EntryEditorResult }
	| { type: "error"; error: EntryEditorError }
	| { type: "idle" };

function getDescriptor(config: Config, target: EditorTarget): AnyCollection | AnySingleton {
	return target.kind === "collection"
		? config.collections[target.collection]!
		: config.singletons[target.singleton]!;
}

const compareLocaleKey = "cms:compare-locale";

/** Everything in it stays the same object until it changes, so components can skip rendering what did not. */
export interface EntryEditorState {
	/** The collection, or singleton, with its `fields`, and `translatedFields`. */
	descriptor: AnyCollection | AnySingleton;
	/** The id of the entry. For new ones derived from the title, unless changed with `setId()`. */
	id: string;
	idIssues: ReadonlyArray<Issue>;
	/** `undefined` for new entries without one. */
	title: string | undefined;
	/** What is edited, including unsaved changes. */
	data: unknown;
	/**
	 * The path is relative to the entry. For translated fields it starts with `translations`, and the locale. Another
	 * function whenever `data` changes.
	 */
	getValue: (path: Path) => unknown;
	/**
	 * Changes when `data` is replaced, with the changes of someone else, or an earlier version. Use it as the `key` of fields which keep their own
	 * state, e.g. rich text editors.
	 */
	version: number;
	/** By dot path, see `toDotPath()`. */
	issues: IssuesByPath;
	/** The fields with `issues`, in the order of the form, with their labels. */
	issueFields: ReadonlyArray<IssueField>;
	/** Whether there is a draft which cannot be published as it was last saved. */
	isIncomplete: boolean;
	/** Set once the editor tried to save, so that issues are not shown while they are still typing. */
	showIssues: boolean;
	referenceOptions: Readonly<Record<string, ReadonlyArray<Option>>>;
	/** The labels of all collections, by name. */
	collectionLabels: Readonly<Record<string, string>>;

	status: EntryEditorStatus;
	/**
	 * Whether the site shows what was last published here. `undefined` before publishing, for sites which show changes
	 * right away, and if nothing is known.
	 */
	deployment: DeploymentStatus | undefined;
	isBusy: boolean;
	/** Whether there are unsaved changes. */
	isDirty: boolean;
	isNew: boolean;
	hasDraft: boolean;
	isPublished: boolean;
	/** Whether there are published versions to restore, see `createEntryHistoryStore()`. */
	hasHistory: boolean;
	/** `undefined` unless a review was requested. */
	review: ReviewSummary | undefined;
	/** Whether the user may publish, and decide on reviews. Others can request one. */
	canPublish: boolean;
	canDelete: boolean;
	/** Whether the current language can be published without the others. */
	canPublishLocale: boolean;

	/** The language which is edited. Without translated fields, the one links lead to. */
	locale: string | undefined;
	/** What the entry is translated to, including unsaved changes. */
	entryLocales: ReadonlyArray<string>;
	/** A language to show next to the current one, which is remembered for the next entries. */
	compareLocale: string | undefined;
	/** How often a field was copied, by dot path. Use it as a `key`, like `version`. */
	copies: Readonly<Record<string, number>>;

	/** Back to the list of entries. */
	backUrl: string;
	/** The page of the published entry, and of its draft, if there are any. */
	siteUrl: string | undefined;
	previewUrl: string | undefined;
	/** Whether there is no `previewUrl` only because the draft is incomplete. */
	isPreviewIncomplete: boolean;
}

/** These always stay the same functions, and work on the latest state. */
export interface EntryEditorActions {
	/** Only for new entries. Without an id, it is derived from the title again. */
	setId: (id: string | undefined) => void;
	setValue: (path: Path, value: unknown) => void;
	/** Adds a file which was just uploaded to `referenceOptions`, which are loaded with the page. */
	addMedia: (option: Option) => void;
	/** How the entry differs from the published version, including unsaved changes. */
	getChanges: () => ReadonlyArray<Change>;
	/** What `restore()` would change. */
	getRestoreChanges: (version: unknown) => ReadonlyArray<Change>;
	/**
	 * Published entries, and files, which an earlier version uses, but which do not exist anymore: only their id is stored.
	 * The site leaves them out, so warn before restoring it.
	 */
	getMissingReferences: (version: unknown) => ReadonlyArray<{ collection: string; id: string }>;
	/**
	 * Replaces what is edited with the data of an earlier version, except for read-only fields. It is not saved, so it can be
	 * checked, and changed, before.
	 */
	restore: (version: unknown) => void;
	/** What else is published with the current language: labels of changed shared fields, and new sections. */
	getSharedChanges: () => { sharedChanges: ReadonlyArray<string>; hasNewSections: boolean };
	/**
	 * Saves, publishes, etc. Validates first, and never throws: see `status` for the result. Does nothing while another
	 * action is running. Only `request-changes` needs a `note`, which says what to change.
	 */
	run: (action: EntryAction, options?: { note?: string }) => Promise<void>;
	selectLocale: (locale: string) => void;
	compareWith: (locale: string | undefined) => void;
	/** Adds a translation to the current language: empty, or as a copy of the one to `source`. */
	addTranslation: (source?: string) => void;
	/** Removes the translation to the current language. */
	removeTranslation: () => void;
	/** Replaces the value at `path` with a copy. */
	copyField: (path: Path, source: Path) => void;
}

/** What components work with. */
export type EntryEditor = EntryEditorActions & EntryEditorState;

export interface EntryEditorStore extends EntryEditorActions, Store<EntryEditorState> {
	/**
	 * Warns before unsaved changes are lost, saves with Ctrl+S, and keeps `deployment` up to date. Call it when the editor is shown, and the function it
	 * returns when it is removed.
	 */
	connect: () => () => void;
}

/** What is kept. Everything else in `EntryEditorState` is derived from it. */
interface InternalState {
	data: unknown;
	/** Including files which were uploaded while the editor is open. */
	referenceOptions: Readonly<Record<string, ReadonlyArray<Option>>>;
	/** The data as last saved, or loaded, as json. */
	savedJson: string;
	revision: string;
	hasDraft: boolean;
	isPublished: boolean;
	publishedData: unknown;
	review: ReviewSummary | undefined;
	status: EntryEditorStatus;
	deployment: DeploymentStatus | undefined;
	showIssues: boolean;
	serverIssues: ReadonlyArray<Pick<Issue, "path" | "reason">>;
	customId: string | undefined;
	/** Of the draft of a new entry, which is saved before a review is requested. */
	createdId: string | undefined;
	mergeCount: number;
	copies: Readonly<Record<string, number>>;
	locale: string | undefined;
	requestedCompareLocale: string | undefined;
}

/**
 * The state of the editor for an entry, without any ui, and for any framework: what is edited, whether it is valid, and
 * saving and publishing it. Only works in the browser. The options are only read once.
 */
export function createEntryEditorStore(options: EntryEditorOptions): EntryEditorStore {
	const { config, target, canPublish } = options;
	const descriptor = getDescriptor(config, target);
	const isNew = target.kind === "collection" && target.id == null;

	/** E.g. from the list of entries in one language. */
	const requestedLocale = getRequestedLocale();

	function getRequestedLocale(): string | undefined {
		const value = new URLSearchParams(window.location.search).get("locale");

		return value != null && Object.hasOwn(config.locales, value) ? value : undefined;
	}

	/** New entries start with a translation to the first locale, unless another one is requested. */
	function getInitialData(): unknown {
		const data = options.initialData ?? descriptor.defaultValue();
		const [defaultLocale] = getEntryLocales(config, descriptor, data);

		return isNew &&
			isTranslatable(descriptor) &&
			requestedLocale != null &&
			defaultLocale != null &&
			requestedLocale !== defaultLocale
			? removeTranslation(
					descriptor,
					addTranslation(descriptor, data, requestedLocale),
					defaultLocale,
				)
			: addSectionIds(descriptor, data);
	}

	const initialData = getInitialData();

	function getEntryKey(id: string | undefined): string {
		return target.kind === "collection"
			? `collections/${target.collection}/${id ?? ""}`
			: `singletons/${target.singleton}`;
	}

	const deployments =
		options.hasDeployments === true
			? createDeploymentTracker({
					entry: isNew
						? undefined
						: getEntryKey(target.kind === "collection" ? target.id : undefined),
					load: loadDeploymentStatus,
					onChange(deployment) {
						update({ deployment });
					},
				})
			: undefined;

	const store = createStore<InternalState>({
		data: initialData,
		referenceOptions: options.referenceOptions,
		savedJson: JSON.stringify(initialData),
		revision: options.revision,
		hasDraft: options.hasDraft,
		isPublished: options.isPublished,
		publishedData: options.publishedData,
		review: options.review,
		status: { type: "idle" },
		deployment: deployments?.initialStatus,
		showIssues: false,
		serverIssues: [],
		customId: undefined,
		createdId: undefined,
		mergeCount: 0,
		copies: {},
		/** What is edited, and linked to. Without translated fields, links lead to the page in the first locale. */
		locale:
			(isTranslatable(descriptor) ? requestedLocale : undefined) ??
			getEntryLocales(config, descriptor, initialData)[0] ??
			getLocales(config)[0],
		/** Kept for the next entries, since usually several are translated in a row. */
		requestedCompareLocale: window.sessionStorage.getItem(compareLocaleKey) ?? undefined,
	});
	const { update } = store;

	const collectionLabels = Object.fromEntries(
		Object.entries(config.collections).map(([name, { label }]) => [name, label]),
	);
	const defaultListUrl =
		target.kind === "collection" ? `/admin/collections/${target.collection}` : "/admin";
	const listUrl = options.listUrl ?? defaultListUrl;

	const getClientIssues = memoizeLast((data: unknown) => validate(descriptor.schema, data));
	/** Only for new entries - see `Collection["id"]`. */
	const getIdIssues = memoizeLast((id: string) =>
		isNew && descriptor.kind === "collection" ? validate(descriptor.idSchema, id) : [],
	);
	const toJson = memoizeLast((data: unknown) => JSON.stringify(data));
	/** These keep their identity until the issues, or translations, change, instead of with every change to the data. */
	const parseIssues = memoizeLast((json: string) =>
		groupIssues(JSON.parse(json) as Array<Pick<Issue, "path" | "reason">>),
	);
	const parseIssueFields = memoizeLast(
		(json: string) => JSON.parse(json) as ReadonlyArray<IssueField>,
	);
	const parseLocales = memoizeLast((json: string) => JSON.parse(json) as Array<string>);
	/**
	 * What links are based on: unsaved changes, e.g. to a date in the url, are not on the site, or in a preview. The
	 * `preview` of the config expects valid data, and incomplete translations are not in previews.
	 */
	const getSaved = memoizeLast((json: string) => {
		const data = JSON.parse(json) as unknown;

		return {
			data,
			issueLocales: new Set(
				validate(descriptor.schema, data).map(({ path }) => getPathLocale(path)),
			),
		};
	});

	const createGetValue = memoizeLast((data: unknown) => (path: Path) => getIn(data, path));

	const isMedia =
		target.kind === "collection" && target.collection === mediaCollectionName && !isNew;

	const derive = memoizeLast((state: InternalState): EntryEditorState => {
		const { data, locale, publishedData, hasDraft, isPublished } = state;

		const slugSource =
			descriptor.kind === "collection" ? getFieldValue(descriptor, data, descriptor.slug.from) : "";
		const id =
			target.kind === "collection" && target.id != null
				? target.id
				: (state.customId ?? slugify(typeof slugSource === "string" ? slugSource : ""));
		const title =
			descriptor.kind === "singleton"
				? descriptor.label
				: isMedia
					? getMediaLabel(data as MediaEntryData)
					: typeof slugSource === "string" && slugSource.trim() !== ""
						? slugSource
						: isNew
							? undefined
							: id;

		const entryLocales = parseLocales(JSON.stringify(getEntryLocales(config, descriptor, data)));
		const publishedLocales = getEntryLocales(config, descriptor, publishedData);

		const saved = getSaved(state.savedJson);
		const siteUrl =
			!isNew && !saved.issueLocales.has(undefined) && !saved.issueLocales.has(locale)
				? getEntryPath(config, descriptor, { id, data: saved.data }, locale)
				: undefined;
		const issues = parseIssues(JSON.stringify([...getClientIssues(data), ...state.serverIssues]));
		const isIncomplete = hasDraft && saved.issueLocales.size > 0;
		const hasSitePage =
			isPublished && (locale == null || publishedLocales.includes(locale)) && siteUrl != null;

		return {
			descriptor,
			id,
			idIssues: getIdIssues(id),
			title,
			data,
			getValue: createGetValue(data),
			version: state.mergeCount,
			issues,
			issueFields: parseIssueFields(
				JSON.stringify(getIssueFields(descriptor, data, issues.keys())),
			),
			isIncomplete,
			showIssues: state.showIssues,
			referenceOptions: state.referenceOptions,
			collectionLabels,

			status: state.status,
			deployment: state.deployment,
			isBusy: state.status.type === "busy",
			isDirty: toJson(data) !== state.savedJson,
			isNew,
			hasDraft,
			isPublished,
			hasHistory: options.hasHistory === true && isPublished,
			review: state.review,
			canPublish,
			/** An entry which was never published only exists as a draft, so deleting it discards the draft - which anyone may. */
			canDelete: target.kind === "collection" && !isNew && (canPublish || !isPublished),
			/** Only makes a difference with other languages. */
			canPublishLocale:
				canPublish &&
				isTranslatable(descriptor) &&
				locale != null &&
				entryLocales.includes(locale) &&
				new Set([...entryLocales, ...publishedLocales]).size > 1,

			locale,
			entryLocales,
			compareLocale: entryLocales.find(
				(name) => name === state.requestedCompareLocale && name !== locale,
			),
			copies: state.copies,

			/** Back to the list in one language, if that is where the editor was opened from. */
			backUrl:
				target.kind === "collection" &&
				options.listUrl == null &&
				isTranslatable(descriptor) &&
				requestedLocale != null &&
				locale != null
					? `${listUrl}?locale=${encodeURIComponent(locale)}`
					: listUrl,
			siteUrl: hasSitePage ? siteUrl : undefined,
			previewUrl: siteUrl != null && hasDraft ? getPreviewUrl(config, siteUrl) : undefined,
			isPreviewIncomplete: isIncomplete && siteUrl == null && descriptor.preview != null,
		};
	});

	function getState(): EntryEditorState {
		return derive(store.getState());
	}

	/** Keeps the language when the page is reloaded, e.g. after discarding a draft. */
	function selectLocale(locale: string): void {
		update({ locale });

		const url = new URL(window.location.href);
		url.searchParams.set("locale", locale);
		window.history.replaceState(window.history.state, "", url);
	}

	function handleError(error: ApiError): void {
		update({
			serverIssues: error.code === "invalid-entry" ? [...error.issues] : [],
			/** Not all actions validate first, e.g. approving. */
			...(error.code === "invalid-entry" ? { showIssues: true } : {}),
			status: { type: "error", error },
		});
	}

	/** The approval of a draft ends when `data` is saved, unless nothing changed. The server does the same. */
	function getReviewAfterChange(data: unknown): ReviewSummary | undefined {
		const { review, savedJson } = store.getState();

		if (review?.status !== "approved" || JSON.stringify(data) === savedJson) {
			return review;
		}

		const { requestedBy, requestedAt } = review;

		return { status: "requested", requestedBy, requestedAt };
	}

	/** Goes on with what was saved, i.e. `data`. */
	function getSavedChanges(
		data: unknown,
		{ revision, merged }: SavedDraft,
	): Partial<InternalState> {
		if (merged == null) {
			return {
				revision,
				hasDraft: true,
				savedJson: JSON.stringify(data),
				review: getReviewAfterChange(data),
			};
		}

		const current = store.getState();

		return {
			revision,
			hasDraft: true,
			savedJson: JSON.stringify(merged.data),
			/** Keeps what was entered while saving. */
			data:
				current.data === data
					? merged.data
					: mergeChanges(descriptor, { base: data, mine: current.data, theirs: merged.data }).data,
			mergeCount: current.mergeCount + 1,
			isPublished: merged.publishedData !== undefined,
			publishedData: merged.publishedData,
			review: merged.review,
		};
	}

	async function run(action: EntryAction, { note = "" }: { note?: string } = {}): Promise<void> {
		const { id, idIssues, isBusy, isDirty, canPublishLocale } = getState();

		if (isBusy) {
			return;
		}

		/** What can still be edited while the action runs must not change what is saved. */
		const { data, locale, publishedData, revision, hasDraft, isPublished } = store.getState();

		update({
			serverIssues: [],
			/** Was seen, and is not about what is done next. */
			...(store.getState().deployment === "ready" ? { deployment: undefined } : {}),
		});

		const localeVersion =
			action === "publish-locale"
				? getLocaleVersion(descriptor, { data, published: publishedData, locale: locale! })
				: undefined;

		if (
			action === "save" ||
			action === "publish" ||
			action === "publish-locale" ||
			action === "review"
		) {
			update({ showIssues: true });

			const clientIssues = getClientIssues(data);
			const blockingIssues =
				localeVersion != null
					? validate(descriptor.schema, localeVersion.data)
					: action === "save"
						? clientIssues.filter((issue) => !issue.isAllowedInDraft)
						: clientIssues;
			const isInOtherLocales = blockingIssues.every(
				({ path }) => ![undefined, locale].includes(getPathLocale(path)),
			);

			if (blockingIssues.length > 0 || idIssues.length > 0) {
				/** Fields in other languages are not visible, so the first one with an issue is shown - unless there are visible ones. */
				if (blockingIssues.length > 0 && isInOtherLocales) {
					selectLocale(getPathLocale(blockingIssues[0]!.path)!);
				}

				update({
					status: {
						type: "error",
						error:
							action === "save" && blockingIssues.length === 0
								? { code: "missing-id" }
								: {
										code: "invalid-fields",
										/** The other languages can wait. */
										...(action === "publish" && canPublishLocale && isInOtherLocales
											? { publishableLocale: locale }
											: {}),
									},
					},
				});
				return;
			}
		}

		update({ status: { type: "busy", action } });

		const client = createEntryClient(target.kind === "collection" ? { ...target, id } : target);

		/** Fails if there already is an entry with this id. Requesting a review can be tried again with the draft it saved. */
		const creates = isNew && id !== store.getState().createdId ? { isNew } : {};

		/** Sends an action's request, based on `base` - the loaded revision, or that of a draft saved right before. */
		function request(
			action: Exclude<EntryAction, "save">,
			base: string,
		): Promise<ApiResult<Partial<PublishedEntry & ReviewedDraft>>> {
			switch (action) {
				case "publish": {
					return client.publish({ data, revision: base, ...creates });
				}

				case "publish-locale": {
					return client.publish({ data, revision: base, locale, ...creates });
				}

				case "review": {
					return client.requestReview({ revision: base });
				}

				case "approve": {
					return client.approve({ revision: base });
				}

				case "request-changes": {
					return client.requestChanges({ revision: base, note });
				}

				case "withdraw-review": {
					return client.withdrawReview({ revision: base });
				}

				case "discard": {
					return client.discardDraft({ revision: base });
				}

				case "delete": {
					return isPublished
						? client.remove({ revision: base })
						: client.discardDraft({ revision: base });
				}
			}
		}

		/** After publishing one language, before what was saved changes below. */
		const remainingReview = getReviewAfterChange(data);

		try {
			let base = revision;

			/** A review is of what the editor sees, so unsaved changes are saved first. */
			if (action === "review" && (isDirty || !hasDraft)) {
				const saved = await client.saveDraft({ data, revision: base, ...creates });

				if (!saved.ok) {
					handleError(saved.error);
					return;
				}

				base = saved.data.revision;

				const changes = getSavedChanges(data, saved.data);

				if (saved.data.merged != null) {
					update({
						...changes,
						status: { type: "error", error: { code: "merged-before-review" } },
					});
					return;
				}

				update({ ...changes, createdId: isNew ? id : undefined });
			}

			const result =
				action === "save"
					? await client.saveDraft({ data, revision: base, ...creates })
					: await request(action, base);

			if (!result.ok) {
				handleError(result.error);
				return;
			}

			/**
			 * Nothing to lose anymore - no warning when navigating away below. Withdrawing, and deciding on, a review does not
			 * save changes, and what was saved in an existing draft can include changes of someone else, see below.
			 */
			if (isNew || !["approve", "request-changes", "save", "withdraw-review"].includes(action)) {
				update({ savedJson: JSON.stringify(data) });
			}

			if (action === "delete") {
				window.location.assign(listUrl);
				return;
			}

			/** Shows the published version again. */
			if (action === "discard") {
				window.location.reload();
				return;
			}

			if (action === "publish" || action === "publish-locale") {
				const { publishedRevision } = result.data as PublishedEntry;

				deployments?.start({ entry: getEntryKey(id), revision: publishedRevision });
			}

			/** New entries are shown again on a page of their own. */
			if (isNew) {
				const editUrl = `${defaultListUrl}/entries/${id}`;

				window.location.assign(
					isTranslatable(descriptor) && locale != null
						? `${editUrl}?locale=${encodeURIComponent(locale)}`
						: editUrl,
				);
				return;
			}

			const body = result.data as PublishedEntry & ReviewedDraft & SavedDraft;
			const at = new Date();
			const changes = { revision: body.revision, showIssues: false };

			switch (action) {
				case "save": {
					const isMerged = body.merged != null;
					const isIncomplete =
						validate(descriptor.schema, isMerged ? body.merged!.data : data).length > 0;

					update({
						...changes,
						...getSavedChanges(data, body),
						status: { type: "done", result: { action, at, isIncomplete, isMerged } },
					});
					break;
				}

				case "approve":
				case "request-changes":
				case "review": {
					update({
						...changes,
						review: body.review,
						status: { type: "done", result: { action, at } },
					});
					break;
				}

				case "withdraw-review": {
					update({
						...changes,
						review: undefined,
						status: { type: "done", result: { action, at } },
					});
					break;
				}

				case "publish": {
					update({
						...changes,
						/** Only if deleting it failed. It can be discarded, or published again. */
						hasDraft: body.hasDraft,
						isPublished: true,
						publishedData: data,
						review: undefined,
						status: { type: "done", result: { action, at } },
					});
					break;
				}

				case "publish-locale": {
					update({
						...changes,
						hasDraft: body.hasDraft,
						isPublished: true,
						publishedData: localeVersion!.data,
						review: body.hasDraft ? remainingReview : undefined,
						status: { type: "done", result: { action, at, locale: locale! } },
					});
					break;
				}
			}
		} catch {
			update({ status: { type: "error", error: { code: "network" } } });
		}
	}

	return {
		getState,
		subscribe: store.subscribe,

		connect() {
			function onBeforeUnload(event: BeforeUnloadEvent): void {
				if (getState().isDirty) {
					event.preventDefault();
				}
			}

			function onKeyDown(event: KeyboardEvent): void {
				if ((event.ctrlKey || event.metaKey) && event.key === "s") {
					event.preventDefault();
					void run("save");
				}
			}

			window.addEventListener("beforeunload", onBeforeUnload);
			window.addEventListener("keydown", onKeyDown);
			const disconnectDeployments = deployments?.connect();

			return () => {
				window.removeEventListener("beforeunload", onBeforeUnload);
				window.removeEventListener("keydown", onKeyDown);
				disconnectDeployments?.();
			};
		},

		run,
		selectLocale,

		setId(customId) {
			update({ customId });
		},

		setValue(path, value) {
			update({ data: setIn(store.getState().data, path, value) });
		},

		addMedia(option) {
			const { referenceOptions } = store.getState();
			const options = referenceOptions[mediaCollectionName] ?? [];

			/** Files which are not uploaded again, since they are in the media library already. */
			if (options.some(({ id }) => id === option.id)) {
				return;
			}

			update({
				referenceOptions: {
					...referenceOptions,
					[mediaCollectionName]: [option, ...options],
				},
			});
		},

		getChanges() {
			const { data, publishedData } = store.getState();

			return getChanges(descriptor, { before: publishedData, after: data });
		},

		getRestoreChanges(version) {
			const { data, publishedData } = store.getState();

			return getChanges(descriptor, {
				before: data,
				after: getRestoredData(descriptor, { version, published: publishedData }),
			});
		},

		getMissingReferences(version) {
			const { referenceOptions } = store.getState();
			const missing = new Map<string, { collection: string; id: string }>();

			for (const { collection, id } of collectReferences(descriptor.storedFields, version)) {
				if (referenceOptions[collection]?.some((option) => option.id === id) === false) {
					missing.set(`${collection}/${id}`, { collection, id });
				}
			}

			return [...missing.values()];
		},

		restore(version) {
			const { publishedData, mergeCount } = store.getState();

			update({
				data: getRestoredData(descriptor, { version, published: publishedData }),
				mergeCount: mergeCount + 1,
				serverIssues: [],
				/** It may not match the schema anymore. */
				showIssues: true,
				status: { type: "idle" },
			});
		},

		getSharedChanges() {
			const { data, publishedData, locale } = store.getState();
			const { sharedChanges, hasNewSections } = getLocaleVersion(descriptor, {
				data,
				published: publishedData,
				locale: locale!,
			});

			return { sharedChanges, hasNewSections };
		},

		compareWith(locale) {
			update({ requestedCompareLocale: locale });

			if (locale != null) {
				window.sessionStorage.setItem(compareLocaleKey, locale);
			} else {
				window.sessionStorage.removeItem(compareLocaleKey);
			}
		},

		addTranslation(source) {
			const { data, locale } = store.getState();

			if (isTranslatable(descriptor) && locale != null) {
				update({ data: addTranslation(descriptor, data, locale, source) });
			}
		},

		removeTranslation() {
			const { data, locale } = store.getState();

			if (isTranslatable(descriptor) && locale != null) {
				update({ data: removeTranslation(descriptor, data, locale) });
			}
		},

		copyField(path, source) {
			const { data, copies } = store.getState();
			const key = toDotPath(path);

			update({
				data: setIn(data, path, getIn(data, source)),
				copies: { ...copies, [key]: (copies[key] ?? 0) + 1 },
			});
		},
	};
}
