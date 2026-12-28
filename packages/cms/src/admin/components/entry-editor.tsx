import {
	Check,
	ChevronLeft,
	EllipsisVertical,
	ExternalLink,
	FileDiff,
	Globe,
	History,
	Eye,
	MessageSquareReply,
	MessageSquareX,
	Trash2,
	Undo2,
} from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { FormContext as FormPropsContext, type FormProps } from "react-aria-components/Form";
import { I18nProvider } from "react-aria-components/I18nProvider";

import { ChangesList } from "./changes-list.tsx";
import { Comments } from "./comments.tsx";
import { EntryHistory } from "./entry-history.tsx";
import { EntryUsages } from "./entry-usages.tsx";
import {
	FieldsControl,
	FormContext,
	type FormContextValue,
	GetValueContext,
	isEmptyValue,
} from "./field-control.tsx";
import { FieldLabel } from "./field-label.tsx";
import { LanguageMenu } from "./language-menu.tsx";
import { MissingTranslation } from "./missing-translation.tsx";
import { ReviewBadge } from "./review-badge.tsx";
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
import { Textarea } from "./ui/textarea.tsx";
import { Text } from "./ui/text.tsx";
import type { Path } from "../../editor/form.ts";
import type { EntryAction, EntryEditorOptions } from "../../editor/entry-editor.ts";
import { useEntryEditor } from "../../react/use-entry-editor.ts";
import {
	getErrorMessage,
	getIssueMessage,
	getResultMessage,
	getReviewDescription,
} from "../shared/messages.ts";
import { maxReviewNoteLength } from "../../shared/review-note.ts";
import { mediaCollectionName } from "../../shared/media-collection.ts";
import { hasTranslations } from "../../schema/fields.ts";
import { isTranslatable } from "../../schema/translations.ts";

export type EntryEditorProps = EntryEditorOptions;

const busyLabels: Record<EntryAction, string> = {
	approve: "Approving…",
	delete: "Deleting…",
	discard: "Discarding draft…",
	publish: "Publishing…",
	"publish-locale": "Publishing…",
	"request-changes": "Requesting changes…",
	review: "Requesting review…",
	save: "Saving draft…",
	"withdraw-review": "Withdrawing review request…",
};

/** For the inputs in the form: issues are shown by the form itself, not by the browser. */
const formProps: FormProps = { validationBehavior: "aria" };

export function EntryEditor(props: EntryEditorProps): ReactNode {
	const { config, target } = props;
	const editor = useEntryEditor(props);
	const {
		descriptor,
		id,
		status,
		isBusy,
		isDirty,
		isNew,
		hasDraft,
		isPublished,
		hasHistory,
		review,
		canPublish,
		canDelete,
		canPublishLocale,
		run,
		issues,
		showIssues,
		referenceOptions,
		collectionLabels,
		locale,
		entryLocales,
		siteUrl,
		previewUrl,
	} = editor;

	const title = editor.title ?? `New ${descriptor.label.toLowerCase()} entry`;

	const [confirm, setConfirm] = useState<
		"copy-field" | "delete" | "discard" | "publish-locale" | "remove-translation" | null
	>(null);
	const [isShowingChanges, setIsShowingChanges] = useState(false);
	const [isShowingHistory, setIsShowingHistory] = useState(false);
	const [isRequestingChanges, setIsRequestingChanges] = useState(false);
	const [note, setNote] = useState("");
	/** Contributors, who cannot publish. Again after making the changes which were requested. */
	const canRequestReview = !canPublish && (review == null || review.status === "changes-requested");
	const [copy, setCopy] = useState<{ path: Path; source: Path; label: string; from: string }>();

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
	const localeLabel = locale != null ? config.locales[locale]?.label : undefined;
	const isMedia = target.kind === "collection" && target.collection === mediaCollectionName;

	const state: { label: string; intent: BadgeProps["intent"] } = isPublished
		? hasDraft
			? { label: "Unpublished changes", intent: "warning" }
			: { label: "Published", intent: "success" }
		: hasDraft
			? { label: "Draft, not published yet", intent: "secondary" }
			: { label: "Not saved yet", intent: "outline" };

	const hasOwnFields =
		descriptor.translatedFields == null || Object.keys(descriptor.translatedFields).length > 0;
	const isTranslationMissing =
		isTranslatable(descriptor) && locale != null && !entryLocales.includes(locale);

	function describePublishLocale(): string {
		const { sharedChanges, hasNewSections } = editor.getSharedChanges();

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

	const { compareLocale, copies, getValue } = editor;
	const isTranslated = isTranslatable(descriptor);

	/** For event handlers, which can then keep their identity - see `GetValueContext`. */
	const latestEditor = useRef(editor);
	useLayoutEffect(() => {
		latestEditor.current = editor;
	});

	const translation = useMemo((): FormContextValue["translation"] => {
		return isTranslated && locale != null
			? {
					locales: config.locales,
					locale,
					onSelectLocale(value) {
						latestEditor.current.selectLocale(value);
					},
					entryLocales,
					compareLocale,
					onCompare(value) {
						latestEditor.current.compareWith(value);
					},
					copies,
					onCopyField({ path, source, field, sourceLabel }) {
						if (isEmptyValue(field, latestEditor.current.getValue(path))) {
							latestEditor.current.copyField(path, source);
						} else {
							setCopy({ path, source, label: field.label, from: sourceLabel });
							setConfirm("copy-field");
						}
					},
				}
			: undefined;
	}, [isTranslated, config, locale, entryLocales, compareLocale, copies]);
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
				<GetValueContext value={getValue}>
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
										href={editor.backUrl}
										className="cms:flex cms:items-center cms:gap-1 cms:text-sm/6 cms:font-normal cms:text-muted-fg cms:inline-fit cms:hover:text-fg"
									>
										<ChevronLeft aria-hidden={true} className="cms:block-4 cms:inline-4" />
										{descriptor.label}
									</Link>
									<Heading className="cms:truncate">{title}</Heading>
									<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2 cms:text-sm/6">
										<Badge intent={state.intent}>{state.label}</Badge>
										{hasDraft && review != null && <ReviewBadge status={review.status} />}
										<span aria-live="polite" className="cms:text-muted-fg">
											{status.type === "busy" && busyLabels[status.action]}
											{status.type === "done" &&
												!isDirty &&
												getResultMessage(status.result, config.locales)}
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
									{isPublished && (hasDraft || isDirty) && (
										<Button
											intent="plain"
											onPress={() => {
												setIsShowingChanges(true);
											}}
										>
											<FileDiff aria-hidden={true} />
											Show changes
										</Button>
									)}
									{!isNew && (
										<Comments
											target={target}
											descriptor={descriptor}
											data={editor.data}
											locales={config.locales}
											locale={locale}
										/>
									)}
									{previewUrl != null && (
										<Link
											href={previewUrl}
											target="_blank"
											rel="noreferrer"
											className={buttonStyles({ intent: "plain" })}
										>
											<Eye aria-hidden={true} />
											Preview
										</Link>
									)}
									{siteUrl != null && (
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
										(hasDraft && review != null) ||
										canDelete ||
										hasHistory ||
										canPublishLocale) && (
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
													if (key === "withdraw-review" || key === "approve") {
														void run(key);
														return;
													}

													if (key === "request-changes") {
														setNote("");
														setIsRequestingChanges(true);
														return;
													}

													if (key === "history") {
														setIsShowingHistory(true);
														return;
													}

													setConfirm(
														key === "discard" || key === "publish-locale" ? key : "delete",
													);
												}}
											>
												{canPublishLocale && (
													<MenuItem id="publish-locale" textValue={`Publish only ${localeLabel}`}>
														<Globe aria-hidden={true} />
														<MenuLabel>Publish only {localeLabel}</MenuLabel>
													</MenuItem>
												)}
												{hasDraft &&
													canPublish &&
													review != null &&
													review.status !== "approved" && (
														<MenuItem id="approve" textValue="Approve">
															<Check aria-hidden={true} />
															<MenuLabel>Approve</MenuLabel>
														</MenuItem>
													)}
												{hasDraft && canPublish && review != null && (
													<MenuItem id="request-changes" textValue="Request changes">
														<MessageSquareReply aria-hidden={true} />
														<MenuLabel>Request changes</MenuLabel>
													</MenuItem>
												)}
												{hasDraft && review != null && (
													<MenuItem id="withdraw-review" textValue="Withdraw review request">
														<MessageSquareX aria-hidden={true} />
														<MenuLabel>Withdraw review request</MenuLabel>
													</MenuItem>
												)}
												{hasHistory && (
													<MenuItem id="history" textValue="History">
														<History aria-hidden={true} />
														<MenuLabel>History</MenuLabel>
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
										intent={canPublish || canRequestReview ? "outline" : "primary"}
										isDisabled={isBusy}
									>
										Save draft
									</Button>
									{canRequestReview && (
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
											{confirm === "delete" && !isMedia && <EntryUsages target={target} />}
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
														editor.removeTranslation();
														return;
													}

													if (confirm === "copy-field") {
														editor.copyField(copy!.path, copy!.source);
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

							<ModalContent
								size="md"
								isOpen={isRequestingChanges}
								onOpenChange={setIsRequestingChanges}
							>
								{({ close }) => (
									<>
										<ModalHeader>
											<ModalTitle>Request changes?</ModalTitle>
										</ModalHeader>
										<ModalBody>
											<TextField
												value={note}
												onChange={setNote}
												maxLength={maxReviewNoteLength}
												autoFocus={true}
											>
												<FieldLabel
													label="What should be changed?"
													description="Shown above the draft, until a review is requested again."
												/>
												<Textarea />
											</TextField>
										</ModalBody>
										<ModalFooter>
											<ModalClose intent="outline">Cancel</ModalClose>
											<Button
												isDisabled={note.trim() === ""}
												onPress={() => {
													close();
													void run("request-changes", { note });
												}}
											>
												Request changes
											</Button>
										</ModalFooter>
									</>
								)}
							</ModalContent>

							<ModalContent size="3xl" isOpen={isShowingHistory} onOpenChange={setIsShowingHistory}>
								{({ close }) => <EntryHistory target={target} editor={editor} close={close} />}
							</ModalContent>

							<ModalContent size="3xl" isOpen={isShowingChanges} onOpenChange={setIsShowingChanges}>
								<ModalHeader>
									<ModalTitle>Changes</ModalTitle>
									<ModalDescription>
										{`Compared with the published version${isDirty ? ", including unsaved changes" : ""}.`}
									</ModalDescription>
								</ModalHeader>
								<ModalBody>
									<ChangesList changes={isShowingChanges ? editor.getChanges() : []} />
								</ModalBody>
								<ModalFooter>
									<ModalClose intent="outline">Close</ModalClose>
								</ModalFooter>
							</ModalContent>

							{hasDraft && review?.note != null && (
								<Note intent="warning">
									<p className="cms:font-medium">{getReviewDescription(review)}</p>
									<p className="cms:whitespace-pre-wrap">{review.note}</p>
								</Note>
							)}

							{status.type === "error" && (
								<Note intent="danger" role="alert">
									{getErrorMessage(status.error, config.locales)}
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
													editor.setId(value === "" ? undefined : value);
												}}
												isInvalid={showIssues && editor.idIssues.length > 0}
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
														: editor.idIssues
																.map((issue) => getIssueMessage(issue.reason))
																.join(" ")}
												</FieldError>
											</TextField>
										)}
										{isTranslationMissing ? (
											<MissingTranslation onAdd={editor.addTranslation} />
										) : descriptor.translatedFields != null && locale != null ? (
											/** Remounts, since e.g. the rich text editor keeps its own state. */
											<FieldsControl
												key={`${locale}:${String(editor.version)}`}
												fields={descriptor.translatedFields}
												path={["translations", locale]}
												value={editor.getValue(["translations", locale])}
												onChange={(value) => {
													editor.setValue(["translations", locale], value);
												}}
											/>
										) : (
											<FieldsControl
												key={editor.version}
												fields={descriptor.fields}
												path={[]}
												value={editor.data}
												onChange={(value) => {
													editor.setValue([], value);
												}}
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
											key={editor.version}
											fields={descriptor.fields}
											path={[]}
											value={editor.data}
											onChange={(value) => {
												editor.setValue([], value);
											}}
										/>
									</CardContent>
								</Card>
							)}
						</FormPropsContext>
					</form>
				</GetValueContext>
			</FormContext>
		</I18nProvider>
	);
}
