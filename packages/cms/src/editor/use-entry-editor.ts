import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import type { AnyCollection, AnySingleton, Config } from "../schema/config.ts";
import { mergeChanges } from "../schema/merge.ts";
import { getLocaleVersion } from "../schema/publish-locale.ts";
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
import { slugify } from "../slug.ts";
import {
	type ApiError,
	type ApiResult,
	type EditorTarget,
	type PublishedEntry,
	type SavedDraft,
	createEntryClient,
} from "./client.ts";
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
import type { Option } from "./options.ts";

export interface EntryEditorOptions {
	/** Not serialisable, so it must be imported in the browser, instead of being passed from the server. */
	config: Config;
	target: EditorTarget;
	/** The revision `initialData` was read at - of the draft, if there is one. Saves fail if it changed since. */
	revision: string;
	initialData: unknown;
	hasDraft: boolean;
	isPublished: boolean;
	/** `undefined` if the entry is not published. */
	publishedData: unknown;
	referenceOptions: Record<string, Array<Option>>;
	/** Whether the user may publish, and delete published entries - contributors only save drafts. */
	canPublish: boolean;
	/** Whether someone asked for the draft to be reviewed - and published. */
	isReviewRequested: boolean;
	/** Where the "back" link, and deleting, lead. Defaults to the collection's entry list. */
	listUrl?: string;
}

export type EntryAction =
	"delete" | "discard" | "publish" | "publish-locale" | "review" | "save" | "withdraw-review";

/** What was done. Deleting, and discarding, leave the page instead. */
export type EntryEditorResult = { at: Date } & (
	| { action: "publish-locale"; locale: string }
	| { action: "publish" | "review" | "withdraw-review" }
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

export interface EntryEditor {
	/** The collection, or singleton, with its `fields`, and `translatedFields`. */
	descriptor: AnyCollection | AnySingleton;
	/** The id of the entry. For new ones derived from the title, unless changed with `setId()`. */
	id: string;
	/** Only for new entries. Without an id, it is derived from the title again. */
	setId: (id: string | undefined) => void;
	idIssues: ReadonlyArray<Issue>;
	/** `undefined` for new entries without one. */
	title: string | undefined;
	/** What is edited, including unsaved changes. */
	data: unknown;
	/** The path is relative to the entry. For translated fields it starts with `translations`, and the locale. */
	getValue: (path: Path) => unknown;
	setValue: (path: Path, value: unknown) => void;
	/**
	 * Changes when `data` is replaced with the changes of someone else. Use it as the `key` of fields which keep their own
	 * state, e.g. rich text editors.
	 */
	version: number;
	/** By dot path, see `toDotPath()`. */
	issues: IssuesByPath;
	/** Set once the editor tried to save, so that issues are not shown while they are still typing. */
	showIssues: boolean;
	referenceOptions: Readonly<Record<string, ReadonlyArray<Option>>>;
	/** The labels of all collections, by name. */
	collectionLabels: Readonly<Record<string, string>>;

	status: EntryEditorStatus;
	isBusy: boolean;
	/** Whether there are unsaved changes. */
	isDirty: boolean;
	isNew: boolean;
	hasDraft: boolean;
	isPublished: boolean;
	isReviewRequested: boolean;
	/** Whether the user may publish. Others can request a review. */
	canPublish: boolean;
	canDelete: boolean;
	/** Whether the current language can be published without the others. */
	canPublishLocale: boolean;
	/** What else is published with the current language: labels of changed shared fields, and new sections. */
	getSharedChanges: () => { sharedChanges: ReadonlyArray<string>; hasNewSections: boolean };
	/** Saves, publishes, etc. Validates first, and never throws: see `status` for the result. */
	run: (action: EntryAction) => Promise<void>;

	/** The language which is edited. Without translated fields, the one links lead to. */
	locale: string | undefined;
	selectLocale: (locale: string) => void;
	/** What the entry is translated to, including unsaved changes. */
	entryLocales: ReadonlyArray<string>;
	/** A language to show next to the current one, which is remembered for the next entries. */
	compareLocale: string | undefined;
	compareWith: (locale: string | undefined) => void;
	/** Adds a translation to the current language: empty, or as a copy of the one to `source`. */
	addTranslation: (source?: string) => void;
	/** Removes the translation to the current language. */
	removeTranslation: () => void;
	/** Replaces the value at `path` with a copy. */
	copyField: (path: Path, source: Path) => void;
	/** How often a field was copied, by dot path. Use it as a `key`, like `version`. */
	copies: Readonly<Record<string, number>>;

	/** Back to the list of entries. */
	backUrl: string;
	/** The page of the published entry, and of its draft, if there are any. */
	siteUrl: string | undefined;
	previewUrl: string | undefined;
}

/**
 * The state of the editor for an entry, without any ui: what is edited, whether it is valid, and saving and publishing it.
 * Warns before unsaved changes are lost, and saves with Ctrl+S. Only works in the browser, so do not render components
 * which use it on the server.
 */
export function useEntryEditor(options: EntryEditorOptions): EntryEditor {
	const { config, target, referenceOptions, canPublish } = options;
	const descriptor = getDescriptor(config, target);
	const isNew = target.kind === "collection" && target.id == null;

	/** E.g. from the list of entries in one language. The editor only renders in the browser. */
	const [requestedLocale] = useState(() => {
		const value = new URLSearchParams(window.location.search).get("locale");

		return value != null && Object.hasOwn(config.locales, value) ? value : undefined;
	});
	/** New entries start with a translation to the first locale, unless another one is requested. */
	const [initialData] = useState<unknown>(() => {
		const [defaultLocale] = getEntryLocales(config, descriptor, options.initialData);

		return isNew &&
			isTranslatable(descriptor) &&
			requestedLocale != null &&
			defaultLocale != null &&
			requestedLocale !== defaultLocale
			? removeTranslation(
					descriptor,
					addTranslation(descriptor, options.initialData, requestedLocale),
					defaultLocale,
				)
			: addSectionIds(descriptor, options.initialData);
	});
	const [data, setData] = useState(initialData);
	/** Remounts all fields, since e.g. the rich text editor keeps its own state. */
	const [mergeCount, setMergeCount] = useState(0);

	const [revision, setRevision] = useState(options.revision);
	const [hasDraft, setHasDraft] = useState(options.hasDraft);
	const [isPublished, setIsPublished] = useState(options.isPublished);
	const [publishedData, setPublishedData] = useState(options.publishedData);
	const [isReviewRequested, setIsReviewRequested] = useState(options.isReviewRequested);
	const [status, setStatus] = useState<EntryEditorStatus>({ type: "idle" });
	const [showIssues, setShowIssues] = useState(false);
	const [serverIssues, setServerIssues] = useState<Array<Pick<Issue, "path" | "reason">>>([]);
	const [customId, setCustomId] = useState<string>();
	const [copies, setCopies] = useState<Readonly<Record<string, number>>>({});
	/** What is edited, and linked to. Without translated fields, links lead to the page in the first locale. */
	const [locale, setLocale] = useState<string | undefined>(
		() =>
			(isTranslatable(descriptor) ? requestedLocale : undefined) ??
			getEntryLocales(config, descriptor, initialData)[0] ??
			getLocales(config)[0],
	);

	/** Kept for the next entries, since usually several are translated in a row. */
	const [requestedCompareLocale, setCompareLocale] = useState(() => {
		return window.sessionStorage.getItem(compareLocaleKey) ?? undefined;
	});

	function compareWith(value: string | undefined): void {
		setCompareLocale(value);

		if (value != null) {
			window.sessionStorage.setItem(compareLocaleKey, value);
		} else {
			window.sessionStorage.removeItem(compareLocaleKey);
		}
	}

	/** Keeps the language when the page is reloaded, e.g. after discarding a draft. */
	function selectLocale(value: string): void {
		setLocale(value);

		const url = new URL(window.location.href);
		url.searchParams.set("locale", value);
		window.history.replaceState(window.history.state, "", url);
	}

	function copyField(path: Path, source: Path): void {
		const key = toDotPath(path);

		setData((current: unknown) => setIn(current, path, getIn(current, source)));
		setCopies((current) => {
			return { ...current, [key]: (current[key] ?? 0) + 1 };
		});
	}

	const savedData = useRef(JSON.stringify(initialData));

	const isDirty = JSON.stringify(data) !== savedData.current;
	const isBusy = status.type === "busy";

	/** Keeps its identity until a translation is added, or removed, see `issues`. */
	const entryLocalesKey = JSON.stringify(getEntryLocales(config, descriptor, data));
	const entryLocales = useMemo(
		() => JSON.parse(entryLocalesKey) as Array<string>,
		[entryLocalesKey],
	);
	const publishedLocales = getEntryLocales(config, descriptor, publishedData);
	/** Only makes a difference with other languages. */
	const canSelectPublishLocale =
		canPublish &&
		isTranslatable(descriptor) &&
		locale != null &&
		entryLocales.includes(locale) &&
		new Set([...entryLocales, ...publishedLocales]).size > 1;

	const clientIssues = useMemo(() => validate(descriptor.schema, data), [descriptor, data]);
	/** Keeps its identity until the issues change, so that not every field renders again on every keystroke. */
	const issuesKey = JSON.stringify([...clientIssues, ...serverIssues]);
	const issues = useMemo(
		() => groupIssues(JSON.parse(issuesKey) as Array<Pick<Issue, "path" | "reason">>),
		[issuesKey],
	);
	const collectionLabels = useMemo(
		() =>
			Object.fromEntries(
				Object.entries(config.collections).map(([name, { label }]) => [name, label]),
			),
		[config],
	);

	const slugSource =
		descriptor.kind === "collection" ? getFieldValue(descriptor, data, descriptor.slug.from) : "";
	const id =
		target.kind === "collection" && target.id != null
			? target.id
			: (customId ?? slugify(typeof slugSource === "string" ? slugSource : ""));

	/** Only for new entries - see `Collection["id"]`. */
	const idIssues = useMemo(
		() => (isNew && descriptor.kind === "collection" ? validate(descriptor.idSchema, id) : []),
		[isNew, descriptor, id],
	);

	const title =
		descriptor.kind === "singleton"
			? descriptor.label
			: typeof slugSource === "string" && slugSource.trim() !== ""
				? slugSource
				: isNew
					? undefined
					: id;

	const listUrl =
		options.listUrl ??
		(target.kind === "collection" ? `/admin/collections/${target.collection}` : "/admin");
	/** Back to the list in one language, if that is where the editor was opened from. */
	const backUrl =
		target.kind === "collection" &&
		options.listUrl == null &&
		isTranslatable(descriptor) &&
		requestedLocale != null &&
		locale != null
			? `${listUrl}?locale=${encodeURIComponent(locale)}`
			: listUrl;
	const client = createEntryClient(target.kind === "collection" ? { ...target, id } : target);
	const editUrl =
		target.kind === "collection"
			? `/admin/collections/${target.collection}/entries/${id}`
			: undefined;

	/**
	 * Checks the latest state when the event fires, rather than the state of the last render - which would still be dirty
	 * when navigating away right after saving, e.g. to a newly created entry.
	 */
	const onBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
		if (JSON.stringify(data) !== savedData.current) {
			event.preventDefault();
		}
	});

	useEffect(() => {
		window.addEventListener("beforeunload", onBeforeUnload);

		return () => {
			window.removeEventListener("beforeunload", onBeforeUnload);
		};
	}, []);

	function handleError(error: ApiError): void {
		setServerIssues(error.code === "invalid-entry" ? [...error.issues] : []);
		setStatus({ type: "error", error });
	}

	/** Sends an action's request, based on `base` - the loaded revision, or that of a draft saved right before. */
	function request(
		action: Exclude<EntryAction, "save">,
		base: string,
	): Promise<ApiResult<Partial<PublishedEntry>>> {
		switch (action) {
			case "publish": {
				return client.publish({ data, revision: base });
			}

			case "publish-locale": {
				return client.publish({ data, revision: base, locale });
			}

			case "review": {
				return client.requestReview({ revision: base });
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

	/** Goes on with what was saved. Returns whether this includes changes of someone else. */
	function applySaved({ revision, merged }: SavedDraft): boolean {
		setRevision(revision);
		setHasDraft(true);

		if (merged == null) {
			savedData.current = JSON.stringify(data);

			return false;
		}

		savedData.current = JSON.stringify(merged.data);
		/** Keeps what was entered while saving. */
		setData((current: unknown) =>
			current === data
				? merged.data
				: mergeChanges(descriptor, { base: data, mine: current, theirs: merged.data }).data,
		);
		setMergeCount((count) => count + 1);
		setIsPublished(merged.publishedData !== undefined);
		setPublishedData(merged.publishedData);
		setIsReviewRequested(merged.isReviewRequested);

		return true;
	}

	async function run(action: EntryAction): Promise<void> {
		setServerIssues([]);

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
			setShowIssues(true);

			const blockingIssues =
				localeVersion != null
					? validate(descriptor.schema, localeVersion.data)
					: action === "save"
						? clientIssues.filter((issue) => !issue.isAllowedInDraft)
						: clientIssues;
			/** The other languages can wait. */
			const canPublishLocale =
				action === "publish" &&
				canSelectPublishLocale &&
				blockingIssues.every(({ path }) => ![undefined, locale].includes(getPathLocale(path)));

			if (blockingIssues.length > 0 || idIssues.length > 0) {
				/** Fields in other languages are not visible, so the first one with an issue is shown - unless there are visible ones. */
				if (
					blockingIssues.length > 0 &&
					blockingIssues.every(({ path }) => ![undefined, locale].includes(getPathLocale(path)))
				) {
					selectLocale(getPathLocale(blockingIssues[0]!.path)!);
				}

				setStatus({
					type: "error",
					error:
						action === "save" && blockingIssues.length === 0
							? { code: "missing-id" }
							: {
									code: "invalid-fields",
									...(canPublishLocale ? { publishableLocale: locale } : {}),
								},
				});
				return;
			}
		}

		setStatus({ type: "busy", action });

		try {
			let base = revision;

			/** A review is of what the editor sees, so unsaved changes are saved first. */
			if (action === "review" && (isDirty || !hasDraft)) {
				const saved = await client.saveDraft({ data, revision: base });

				if (!saved.ok) {
					handleError(saved.error);
					return;
				}

				base = saved.data.revision;

				if (applySaved(saved.data)) {
					setStatus({
						type: "error",
						error: { code: "merged-before-review" },
					});
					return;
				}
			}

			const result =
				action === "save"
					? await client.saveDraft({ data, revision: base })
					: await request(action, base);

			if (!result.ok) {
				handleError(result.error);
				return;
			}

			/** Nothing to lose anymore - no warning when navigating away below. Withdrawing does not save changes. */
			if (action !== "withdraw-review" && action !== "save") {
				savedData.current = JSON.stringify(data);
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

			/** For new entries, which are shown again on a page of their own. */
			if (isNew) {
				savedData.current = JSON.stringify(data);
			}

			if (isNew && editUrl != null) {
				window.location.assign(
					isTranslatable(descriptor) && locale != null
						? `${editUrl}?locale=${encodeURIComponent(locale)}`
						: editUrl,
				);
				return;
			}

			const body = result.data as PublishedEntry & SavedDraft;

			setRevision(body.revision);
			setShowIssues(false);

			switch (action) {
				case "save": {
					const isMerged = applySaved(body);
					const isIncomplete =
						validate(descriptor.schema, isMerged ? body.merged!.data : data).length > 0;

					setStatus({
						type: "done",
						result: { action, at: new Date(), isIncomplete, isMerged },
					});
					break;
				}

				case "review": {
					setIsReviewRequested(true);
					setStatus({ type: "done", result: { action, at: new Date() } });
					break;
				}

				case "withdraw-review": {
					setIsReviewRequested(false);
					setStatus({ type: "done", result: { action, at: new Date() } });
					break;
				}

				case "publish": {
					/** Only if deleting it failed. It can be discarded, or published again. */
					setHasDraft(body.hasDraft);
					setIsPublished(true);
					setPublishedData(data);
					setIsReviewRequested(false);
					setStatus({ type: "done", result: { action, at: new Date() } });
					break;
				}

				case "publish-locale": {
					const hasRemainingDraft = body.hasDraft;

					setHasDraft(hasRemainingDraft);
					setIsPublished(true);
					setPublishedData(localeVersion!.data);
					setIsReviewRequested((current) => current && hasRemainingDraft);
					setStatus({
						type: "done",
						result: { action, at: new Date(), locale: locale! },
					});
					break;
				}
			}
		} catch {
			setStatus({
				type: "error",
				error: { code: "network" },
			});
		}
	}

	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if ((event.ctrlKey || event.metaKey) && event.key === "s") {
			event.preventDefault();

			if (!isBusy) {
				void run("save");
			}
		}
	});

	useEffect(() => {
		window.addEventListener("keydown", onKeyDown);

		return () => {
			window.removeEventListener("keydown", onKeyDown);
		};
	}, []);

	/** The url of the saved version - unsaved changes, e.g. to a date in the url, are not on the site, or in a preview. */
	const savedJson = savedData.current;
	const savedDataValue = useMemo(() => JSON.parse(savedJson) as unknown, [savedJson]);
	/** The `preview` of the config expects valid data, and incomplete translations are not in previews. */
	const savedIssueLocales = useMemo(
		() =>
			new Set(validate(descriptor.schema, savedDataValue).map(({ path }) => getPathLocale(path))),
		[descriptor, savedDataValue],
	);
	const siteUrl =
		!isNew && !savedIssueLocales.has(undefined) && !savedIssueLocales.has(locale)
			? getEntryPath(config, descriptor, { id, data: savedDataValue }, locale)
			: undefined;

	/** An entry which was never published only exists as a draft, so deleting it discards the draft - which anyone may. */
	const canDelete = target.kind === "collection" && !isNew && (canPublish || !isPublished);

	const hasSitePage =
		isPublished && (locale == null || publishedLocales.includes(locale)) && siteUrl != null;

	return {
		descriptor,
		id,
		setId: setCustomId,
		idIssues,
		title,
		data,
		getValue: (path) => getIn(data, path),
		setValue(path, value) {
			setData((current: unknown) => setIn(current, path, value));
		},
		version: mergeCount,
		issues,
		showIssues,
		referenceOptions,
		collectionLabels,

		status,
		isBusy,
		isDirty,
		isNew,
		hasDraft,
		isPublished,
		isReviewRequested,
		canPublish,
		canDelete,
		canPublishLocale: canSelectPublishLocale,
		getSharedChanges() {
			const { sharedChanges, hasNewSections } = getLocaleVersion(descriptor, {
				data,
				published: publishedData,
				locale: locale!,
			});

			return { sharedChanges, hasNewSections };
		},
		run,

		locale,
		selectLocale,
		entryLocales,
		compareLocale: entryLocales.find((name) => name === requestedCompareLocale && name !== locale),
		compareWith,
		addTranslation(source) {
			if (isTranslatable(descriptor) && locale != null) {
				setData(addTranslation(descriptor, data, locale, source));
			}
		},
		removeTranslation() {
			if (isTranslatable(descriptor) && locale != null) {
				setData(removeTranslation(descriptor, data, locale));
			}
		},
		copyField,
		copies,

		backUrl,
		siteUrl: hasSitePage ? siteUrl : undefined,
		previewUrl:
			siteUrl != null && hasDraft
				? `${siteUrl}${siteUrl.includes("?") ? "&" : "?"}preview`
				: undefined,
	};
}
