import {
	ChevronLeft,
	EllipsisVertical,
	ExternalLink,
	Globe,
	Eye,
	MessageSquareX,
	Trash2,
	Undo2,
} from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
} from "react";
import { FormContext as FormPropsContext, type FormProps } from "react-aria-components/Form";
import { I18nProvider } from "react-aria-components/I18nProvider";

import { type Path, getIn, groupIssues, setIn, toDotPath, validate } from "./data.ts";
import { EntryUsages } from "./entry-usages.tsx";
import {
	FieldsControl,
	FormContext,
	type FormContextValue,
	isEmptyValue,
} from "./field-control.tsx";
import { FieldLabel } from "./field-label.tsx";
import { LanguageMenu } from "./language-menu.tsx";
import { MissingTranslation } from "./missing-translation.tsx";
import type { Option } from "./options.ts";
import { Badge, type BadgeProps } from "./ui/badge.tsx";
import { Button, buttonStyles } from "./ui/button.tsx";
import { Card, CardContent } from "./ui/card.tsx";
import { FieldError } from "./ui/field.tsx";
import { Heading } from "./ui/heading.tsx";
import { Input } from "./ui/input.tsx";
import { Link } from "./ui/link.tsx";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "./ui/menu.tsx";
import {
	ModalBody,
	ModalClose,
	ModalContent,
	ModalDescription,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from "./ui/modal.tsx";
import { Note } from "./ui/note.tsx";
import { TextField } from "./ui/text-field.tsx";
import { Text } from "./ui/text.tsx";
import { mediaCollectionName } from "../../media/collection.ts";
import type { AnyCollection, AnySingleton, Config } from "../../schema/config.ts";
import { hasTranslations } from "../../schema/fields.ts";
import { mergeChanges } from "../../schema/merge.ts";
import { getLocaleVersion } from "../../schema/publish-locale.ts";
import { addSectionIds } from "../../schema/section-ids.ts";
import {
	addTranslation,
	getEntryLocales,
	getEntryPath,
	getFieldValue,
	getLocales,
	getPathLocale,
	isTranslatable,
	removeTranslation,
} from "../../schema/translations.ts";
import { slugify } from "../../slug.ts";

export type EditorTarget =
	| { kind: "collection"; collection: string; id?: string }
	| { kind: "singleton"; singleton: string };

export interface EntryEditorProps {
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

type Action =
	"delete" | "discard" | "publish" | "publish-locale" | "review" | "save" | "withdraw-review";

type Status =
	| { type: "busy"; action: Action }
	| { type: "done"; message: string }
	| { type: "error"; message: string }
	| { type: "idle" };

interface ErrorBody {
	message?: string;
	/** When the content storage is rate limiting. */
	retryAt?: string;
	issues?: Array<{ path: string; message: string }>;
}

/** Of saving a draft. */
interface SaveBody {
	revision: string;
	/** If someone else changed the entry too: the state of the entry, with the changes of both. */
	merged?: { data: unknown; publishedData?: unknown; isReviewRequested: boolean };
}

function getDescriptor(config: Config, target: EditorTarget): AnyCollection | AnySingleton {
	return target.kind === "collection"
		? config.collections[target.collection]!
		: config.singletons[target.singleton]!;
}

async function send(
	url: string,
	method: "DELETE" | "POST" | "PUT",
	body: unknown,
): Promise<Response> {
	return fetch(url, {
		method,
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

const busyLabels: Record<Action, string> = {
	delete: "Deleting…",
	discard: "Discarding draft…",
	publish: "Publishing…",
	"publish-locale": "Publishing…",
	review: "Requesting review…",
	save: "Saving draft…",
	"withdraw-review": "Withdrawing review request…",
};

function formatTime(date: Date): string {
	return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const compareLocaleKey = "cms:compare-locale";

/** For the inputs in the form: issues are shown by the form itself, not by the browser. */
const formProps: FormProps = { validationBehavior: "aria" };

export function EntryEditor(props: EntryEditorProps): ReactNode {
	const { config, target, referenceOptions, canPublish } = props;
	const descriptor = getDescriptor(config, target);
	const isNew = target.kind === "collection" && target.id == null;

	/** E.g. from the list of entries in one language. The editor only renders in the browser. */
	const [requestedLocale] = useState(() => {
		const value = new URLSearchParams(window.location.search).get("locale");

		return value != null && Object.hasOwn(config.locales, value) ? value : undefined;
	});
	/** New entries start with a translation to the first locale, unless another one is requested. */
	const [initialData] = useState<unknown>(() => {
		const [defaultLocale] = getEntryLocales(config, descriptor, props.initialData);

		return isNew &&
			isTranslatable(descriptor) &&
			requestedLocale != null &&
			defaultLocale != null &&
			requestedLocale !== defaultLocale
			? removeTranslation(
					descriptor,
					addTranslation(descriptor, props.initialData, requestedLocale),
					defaultLocale,
				)
			: addSectionIds(descriptor, props.initialData);
	});
	const [data, setData] = useState(initialData);
	/** Remounts all fields, since e.g. the rich text editor keeps its own state. */
	const [mergeCount, setMergeCount] = useState(0);

	/**
	 * The sticky entry header wraps on narrow viewports, so its height is measured, and exposed as a css variable, to let
	 * sticky rich text toolbars sit below it.
	 */
	const headerRef = useRef<HTMLDivElement>(null);
	const [headerBlockSize, setHeaderBlockSize] = useState(0);
	useEffect(() => {
		const header = headerRef.current;
		if (header == null) {
			return;
		}
		const observer = new ResizeObserver(() => {
			setHeaderBlockSize(header.offsetHeight);
		});
		observer.observe(header);
		return () => {
			observer.disconnect();
		};
	}, []);
	const [revision, setRevision] = useState(props.revision);
	const [hasDraft, setHasDraft] = useState(props.hasDraft);
	const [isPublished, setIsPublished] = useState(props.isPublished);
	const [publishedData, setPublishedData] = useState(props.publishedData);
	const [isReviewRequested, setIsReviewRequested] = useState(props.isReviewRequested);
	const [status, setStatus] = useState<Status>({ type: "idle" });
	const [showIssues, setShowIssues] = useState(false);
	const [serverIssues, setServerIssues] = useState<Array<{ path: string; message: string }>>([]);
	const [customId, setCustomId] = useState<string>();
	const [confirm, setConfirm] = useState<
		"copy-field" | "delete" | "discard" | "publish-locale" | "remove-translation" | null
	>(null);
	const [copy, setCopy] = useState<{ path: Path; source: Path; label: string; from: string }>();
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

	const localeLabel = locale != null ? config.locales[locale]?.label : undefined;
	const entryLocales = getEntryLocales(config, descriptor, data);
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
		() => groupIssues(JSON.parse(issuesKey) as Array<{ path: string; message: string }>),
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
					? `New ${descriptor.label.toLowerCase()} entry`
					: id;

	const listUrl =
		props.listUrl ??
		(target.kind === "collection" ? `/admin/collections/${target.collection}` : "/admin");
	/** Back to the list in one language, if that is where the editor was opened from. */
	const backUrl =
		target.kind === "collection" &&
		props.listUrl == null &&
		isTranslatable(descriptor) &&
		requestedLocale != null &&
		locale != null
			? `${listUrl}?locale=${encodeURIComponent(locale)}`
			: listUrl;
	const isMedia = target.kind === "collection" && target.collection === mediaCollectionName;
	const entryUrl =
		target.kind === "collection"
			? `/api/cms/collections/${target.collection}/entries/${id}`
			: `/api/cms/singletons/${target.singleton}`;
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

	async function readError(response: Response): Promise<string> {
		const body = (await response.json().catch(() => {
			return {};
		})) as ErrorBody;

		setServerIssues(body.issues ?? []);

		if (response.status === 401) {
			return "Your session has expired. Sign in again in another tab, then try again.";
		}

		if (body.retryAt != null) {
			return `The content storage is limiting requests right now. Your changes are not lost - try again after ${formatTime(new Date(body.retryAt))}.`;
		}

		return body.message ?? `Something went wrong (${String(response.status)}).`;
	}

	/** Sends an action's request, based on `base` - the loaded revision, or that of a draft saved right before. */
	function request(action: Action, base: string): Promise<Response> {
		switch (action) {
			case "save": {
				return send(`${entryUrl}/draft`, "PUT", { data, revision: base });
			}

			case "publish": {
				return send(`${entryUrl}/publish`, "POST", { data, revision: base });
			}

			case "publish-locale": {
				return send(`${entryUrl}/publish`, "POST", { data, revision: base, locale });
			}

			case "review": {
				return send(`${entryUrl}/review`, "POST", { revision: base });
			}

			case "withdraw-review": {
				return send(`${entryUrl}/review`, "DELETE", { revision: base });
			}

			case "discard": {
				return send(`${entryUrl}/draft`, "DELETE", { revision: base });
			}

			case "delete": {
				return isPublished
					? send(entryUrl, "DELETE", { revision: base })
					: send(`${entryUrl}/draft`, "DELETE", { revision: base });
			}
		}
	}

	/** Goes on with what was saved. Returns whether this includes changes of someone else. */
	function applySaved({ revision, merged }: SaveBody): boolean {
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

	async function run(action: Action): Promise<void> {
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
					message:
						action === "save" && blockingIssues.length === 0
							? "Please enter an id, or a title, to save a draft."
							: canPublishLocale
								? `Please fix the highlighted fields, or go back to ${localeLabel}, and select “Publish only ${localeLabel}” in the menu.`
								: "Please fix the highlighted fields.",
				});
				return;
			}
		}

		setStatus({ type: "busy", action });

		try {
			let base = revision;

			/** A review is of what the editor sees, so unsaved changes are saved first. */
			if (action === "review" && (isDirty || !hasDraft)) {
				const saved = await request("save", base);

				if (!saved.ok) {
					setStatus({ type: "error", message: await readError(saved) });
					return;
				}

				const body = (await saved.json()) as SaveBody;
				base = body.revision;

				if (applySaved(body)) {
					setStatus({
						type: "error",
						message:
							"Draft saved, with changes someone else made in the meantime. Check these, then request the review again.",
					});
					return;
				}
			}

			const response = await request(action, base);

			if (!response.ok) {
				setStatus({ type: "error", message: await readError(response) });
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

			const body = (await response.json()) as SaveBody & { hasDraft?: boolean };

			setRevision(body.revision);
			setShowIssues(false);

			switch (action) {
				case "save": {
					const isMerged = applySaved(body);
					const isIncomplete =
						validate(descriptor.schema, isMerged ? body.merged!.data : data).length > 0;

					setStatus({
						type: "done",
						message: `${isIncomplete ? "Incomplete draft" : "Draft"} saved at ${formatTime(new Date())}${isMerged ? ", with changes someone else made in the meantime" : ""}`,
					});
					break;
				}

				case "review": {
					setIsReviewRequested(true);
					setStatus({ type: "done", message: `Review requested at ${formatTime(new Date())}` });
					break;
				}

				case "withdraw-review": {
					setIsReviewRequested(false);
					setStatus({ type: "done", message: "Review request withdrawn" });
					break;
				}

				case "publish": {
					setHasDraft(false);
					setIsPublished(true);
					setPublishedData(data);
					setIsReviewRequested(false);
					setStatus({ type: "done", message: `Published at ${formatTime(new Date())}` });
					break;
				}

				case "publish-locale": {
					const hasRemainingDraft = body.hasDraft === true;

					setHasDraft(hasRemainingDraft);
					setIsPublished(true);
					setPublishedData(localeVersion!.data);
					setIsReviewRequested((current) => current && hasRemainingDraft);
					setStatus({
						type: "done",
						message: `${localeLabel} published at ${formatTime(new Date())}`,
					});
					break;
				}
			}
		} catch {
			setStatus({
				type: "error",
				message: "The request failed. Check your connection, and try again.",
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

	const state: { label: string; intent: BadgeProps["intent"] } = isPublished
		? hasDraft
			? { label: "Unpublished changes", intent: "warning" }
			: { label: "Published", intent: "success" }
		: hasDraft
			? { label: "Draft, not published yet", intent: "secondary" }
			: { label: "Not saved yet", intent: "outline" };

	/** An entry which was never published only exists as a draft, so deleting it discards the draft - which anyone may. */
	const canDelete = target.kind === "collection" && !isNew && (canPublish || !isPublished);

	const hasOwnFields =
		descriptor.translatedFields == null || Object.keys(descriptor.translatedFields).length > 0;
	const isTranslationMissing =
		isTranslatable(descriptor) && locale != null && !entryLocales.includes(locale);

	function describePublishLocale(): string {
		const { sharedChanges, hasNewSections } = getLocaleVersion(descriptor, {
			data,
			published: publishedData,
			locale: locale!,
		});

		return [
			"Changes to other languages stay in the draft.",
			sharedChanges.length > 0 &&
				`These changes are for all languages, and are published too: ${sharedChanges.join(", ")}.`,
			hasNewSections && "New sections are published in all languages.",
		]
			.filter((sentence) => sentence !== false)
			.join(" ");
	}

	const confirmation: { title: string; description: string; action: string } =
		confirm === "publish-locale"
			? {
					title: `Publish only ${localeLabel}?`,
					description: describePublishLocale(),
					action: `Publish ${localeLabel}`,
				}
			: confirm === "discard"
				? {
						title: "Discard this draft?",
						description: `The unpublished changes to “${title}” will be lost. The published version stays as it is.`,
						action: "Discard draft",
					}
				: confirm === "remove-translation"
					? {
							title: `Remove the ${localeLabel} translation?`,
							description: `Everything entered in ${localeLabel} will be removed from this entry. It stays on the website until you publish.`,
							action: "Remove translation",
						}
					: confirm === "copy-field"
						? {
								title: `Replace “${copy?.label}” in ${localeLabel}?`,
								description: `What was entered will be replaced with a copy from ${copy?.from}.`,
								action: "Replace",
							}
						: {
								title: "Delete this entry?",
								description: isPublished
									? `“${title}” will be removed from the website, together with any unpublished changes. It can only be restored from the repository history.`
									: `The draft of “${title}” will be deleted.`,
								action: "Delete",
							};

	const translation: FormContextValue["translation"] =
		isTranslatable(descriptor) && locale != null
			? {
					locales: config.locales,
					locale,
					onSelectLocale: selectLocale,
					entryLocales,
					compareLocale: entryLocales.find(
						(name) => name === requestedCompareLocale && name !== locale,
					),
					onCompare: compareWith,
					copies,
					getValue: (path) => getIn(data, path),
					onCopyField({ path, source, field, sourceLabel }) {
						if (isEmptyValue(field, getIn(data, path))) {
							copyField(path, source);
						} else {
							setCopy({ path, source, label: field.label, from: sourceLabel });
							setConfirm("copy-field");
						}
					},
				}
			: undefined;
	const context = useMemo(() => {
		return { issues, showIssues, referenceOptions, collectionLabels, translation };
	}, [issues, showIssues, referenceOptions, collectionLabels, translation]);

	/**
	 * The admin ui is english-only - also for editors whose browser prefers another language, for which react aria's
	 * strings are not bundled, if the app limits them, see the readme.
	 */
	return (
		<I18nProvider locale="en-GB">
			<FormContext value={context}>
				{/* Not react aria's `Form`: it renders all inputs in it again whenever it renders, i.e. on every keystroke. */}
				<form
					className="cms:flex cms:flex-col cms:gap-6"
					style={{ "--entry-header-block-size": `${String(headerBlockSize)}px` } as CSSProperties}
					noValidate={true}
					onSubmit={(event) => {
						event.preventDefault();
						void run("save");
					}}
				>
					<FormPropsContext value={formProps}>
						<div
							ref={headerRef}
							className="cms:sticky cms:inset-bs-14 cms:z-20 cms:-mx-4 cms:flex cms:flex-wrap cms:items-end cms:justify-between cms:gap-x-6 cms:gap-y-3 cms:border-be cms:border-border cms:bg-bg/95 cms:p-4 cms:backdrop-blur-md cms:sm:-mx-6 cms:sm:px-6 cms:md:inset-bs-0 cms:lg:-mx-10 cms:lg:px-10"
						>
							<div className="cms:flex cms:flex-col cms:gap-1 cms:min-inline-0">
								<Link
									href={backUrl}
									className="cms:flex cms:items-center cms:gap-1 cms:text-sm/6 cms:font-normal cms:text-muted-fg cms:inline-fit cms:hover:text-fg"
								>
									<ChevronLeft aria-hidden={true} className="cms:block-4 cms:inline-4" />
									{descriptor.label}
								</Link>
								<Heading className="cms:truncate">{title}</Heading>
								<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2 cms:text-sm/6">
									<Badge intent={state.intent}>{state.label}</Badge>
									{hasDraft && isReviewRequested && <Badge intent="info">Ready for review</Badge>}
									<span aria-live="polite" className="cms:text-muted-fg">
										{status.type === "busy" && busyLabels[status.action]}
										{status.type === "done" && !isDirty && status.message}
										{status.type !== "busy" && isDirty && "Unsaved changes"}
									</span>
								</div>
							</div>
							<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
								<LanguageMenu
									onRemove={() => {
										setConfirm("remove-translation");
									}}
								/>
								{siteUrl != null && hasDraft && (
									<Link
										href={`${siteUrl}${siteUrl.includes("?") ? "&" : "?"}preview`}
										target="_blank"
										rel="noreferrer"
										className={buttonStyles({ intent: "plain" })}
									>
										<Eye aria-hidden={true} />
										Preview
									</Link>
								)}
								{siteUrl != null &&
									isPublished &&
									(locale == null || publishedLocales.includes(locale)) && (
										<Link
											href={siteUrl}
											target="_blank"
											rel="noreferrer"
											className={buttonStyles({ intent: "plain" })}
										>
											<ExternalLink aria-hidden={true} />
											View on site
										</Link>
									)}
								{((hasDraft && isPublished) ||
									(hasDraft && isReviewRequested) ||
									canDelete ||
									canSelectPublishLocale) && (
									<Menu>
										<MenuTrigger
											aria-label="More actions"
											isDisabled={isBusy}
											className={buttonStyles({ intent: "plain", size: "sq-md" })}
										>
											<EllipsisVertical aria-hidden={true} />
										</MenuTrigger>
										<MenuContent
											placement="bottom end"
											onAction={(key) => {
												if (key === "withdraw-review") {
													void run("withdraw-review");
													return;
												}

												setConfirm(key === "discard" || key === "publish-locale" ? key : "delete");
											}}
										>
											{canSelectPublishLocale && (
												<MenuItem id="publish-locale" textValue={`Publish only ${localeLabel}`}>
													<Globe aria-hidden={true} />
													<MenuLabel>Publish only {localeLabel}</MenuLabel>
												</MenuItem>
											)}
											{hasDraft && isReviewRequested && (
												<MenuItem id="withdraw-review" textValue="Withdraw review request">
													<MessageSquareX aria-hidden={true} />
													<MenuLabel>Withdraw review request</MenuLabel>
												</MenuItem>
											)}
											{hasDraft && isPublished && (
												<MenuItem id="discard" textValue="Discard draft">
													<Undo2 aria-hidden={true} />
													<MenuLabel>Discard draft</MenuLabel>
												</MenuItem>
											)}
											{canDelete && (
												<MenuItem id="delete" textValue="Delete" intent="danger">
													<Trash2 aria-hidden={true} />
													<MenuLabel>Delete</MenuLabel>
												</MenuItem>
											)}
										</MenuContent>
									</Menu>
								)}
								<Button
									type="submit"
									intent={canPublish || !isReviewRequested ? "outline" : "primary"}
									isDisabled={isBusy}
								>
									Save draft
								</Button>
								{!canPublish && !isReviewRequested && (
									<Button
										isDisabled={isBusy}
										onPress={() => {
											void run("review");
										}}
									>
										Request review
									</Button>
								)}
								{canPublish && (
									<Button
										isDisabled={isBusy}
										onPress={() => {
											void run("publish");
										}}
									>
										Publish
									</Button>
								)}
							</div>
						</div>

						<ModalContent
							role="alertdialog"
							size="md"
							isOpen={confirm != null}
							onOpenChange={(isOpen) => {
								if (!isOpen) {
									setConfirm(null);
								}
							}}
						>
							{({ close }) => (
								<>
									<ModalHeader>
										<ModalTitle>{confirmation.title}</ModalTitle>
									</ModalHeader>
									<ModalBody>
										<ModalDescription>{confirmation.description}</ModalDescription>
										{/* Files which are used cannot be deleted, and their page lists where. */}
										{confirm === "delete" && !isMedia && <EntryUsages entryUrl={entryUrl} />}
									</ModalBody>
									<ModalFooter>
										<ModalClose intent="outline" autoFocus={true}>
											Cancel
										</ModalClose>
										<Button
											intent={confirm === "publish-locale" ? "primary" : "danger"}
											onPress={() => {
												close();

												if (confirm === "remove-translation") {
													setData(removeTranslation(descriptor, data, locale!));
													return;
												}

												if (confirm === "copy-field") {
													copyField(copy!.path, copy!.source);
													return;
												}

												const action = confirm ?? "delete";
												void run(action);
											}}
										>
											{confirmation.action}
										</Button>
									</ModalFooter>
								</>
							)}
						</ModalContent>

						{status.type === "error" && (
							<Note intent="danger" role="alert">
								{status.message}
							</Note>
						)}

						{/* Empty for entries which only have translated sections. */}
						{(isNew || isTranslationMissing || hasOwnFields) && (
							<Card className="cms:[--gutter:--spacing(4)] cms:sm:[--gutter:--spacing(6)]">
								<CardContent className="cms:flex cms:flex-col cms:gap-6">
									{isNew && (
										<TextField
											value={id}
											onChange={(value) => {
												setCustomId(value === "" ? undefined : value);
											}}
											isInvalid={showIssues && idIssues.length > 0}
											validationBehavior="aria"
										>
											<FieldLabel
												label="Id"
												description="Used in the url. Derived from the title, unless changed. Cannot be changed later."
											/>
											<Input className="cms:font-mono" />
											<FieldError>
												{id === ""
													? "Enter an id."
													: idIssues.map((issue) => issue.message).join(" ")}
											</FieldError>
										</TextField>
									)}
									{isTranslationMissing ? (
										<MissingTranslation
											onAdd={(source) => {
												setData(addTranslation(descriptor, data, locale, source));
											}}
										/>
									) : descriptor.translatedFields != null && locale != null ? (
										/** Remounts, since e.g. the rich text editor keeps its own state. */
										<FieldsControl
											key={`${locale}:${String(mergeCount)}`}
											fields={descriptor.translatedFields}
											path={["translations", locale]}
											value={getIn(data, ["translations", locale])}
											onChange={(value) => {
												setData((current: unknown) =>
													setIn(current, ["translations", locale], value),
												);
											}}
										/>
									) : (
										<FieldsControl
											key={mergeCount}
											fields={descriptor.fields}
											path={[]}
											value={data}
											onChange={setData}
										/>
									)}
								</CardContent>
							</Card>
						)}
						{descriptor.translatedFields != null && Object.keys(descriptor.fields).length > 0 && (
							<Card className="cms:[--gutter:--spacing(4)] cms:sm:[--gutter:--spacing(6)]">
								<CardContent className="cms:flex cms:flex-col cms:gap-6">
									<div>
										<Heading level={2}>Shared content</Heading>
										<Text>
											{hasTranslations(descriptor.fields)
												? "The same in all languages, except for fields which show a language."
												: "The same in all languages."}
										</Text>
									</div>
									<FieldsControl
										key={mergeCount}
										fields={descriptor.fields}
										path={[]}
										value={data}
										onChange={setData}
									/>
								</CardContent>
							</Card>
						)}
					</FormPropsContext>
				</form>
			</FormContext>
		</I18nProvider>
	);
}
