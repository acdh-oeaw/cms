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
} from "./field-control.tsx";
import { type EditorBlocks, EditorBlocksContext } from "./block-editor.tsx";
import { FieldLabel } from "./field-label.tsx";
import { IssueFields } from "./issue-fields.tsx";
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
import { focusField } from "../../editor/focus-field.ts";
import { type LayoutFields, getEntryLayout } from "../../editor/layout.ts";
import type { Path } from "../../editor/form.ts";
import type { IssueField } from "../../editor/issue-fields.ts";
import type { EntryEditorOptions } from "../../editor/entry-editor.ts";
import { useEntryEditor } from "../../react/use-entry-editor.ts";
import {
	deploymentMessages,
	entryActionLabels,
	getChangesDescription,
	getConfirmationMessage,
	getEntryStateLabel,
	getEntryTitle,
	getErrorMessage,
	getIdMessage,
	getIncompleteMessage,
	getResultMessage,
	getReviewDescription,
} from "../shared/messages.ts";
import { isEmptyValue } from "../../editor/translated-fields.ts";
import { getReviewActions } from "../../editor/reviews.ts";
import { maxReviewNoteLength } from "../../shared/review-note.ts";
import { mediaCollectionName } from "../../shared/media-collection.ts";
import { hasTranslations } from "../../schema/fields.ts";
import { isTranslatable } from "../../schema/translations.ts";

export interface EntryEditorProps extends EntryEditorOptions {
	/** Components for custom blocks, and sections, by name, see `BlockComponents`. */
	blocks?: EditorBlocks;
	/** Called with whether there is something to lose if the editor is unmounted, i.e. changes which are not saved yet. */
	onUnsavedChange?: (hasUnsavedChanges: boolean) => void;
}

const noBlocks: EditorBlocks = {};

const deploymentIntents = { failed: "danger", pending: "info", ready: "success" } as const;

/** For the inputs in the form: issues are shown by the form itself, not by the browser. */
const formProps: FormProps = { validationBehavior: "aria" };

export function EntryEditor(props: EntryEditorProps): ReactNode {
	const { blocks = noBlocks, onUnsavedChange, ...options } = props;
	const { config, target } = options;
	const editor = useEntryEditor(options);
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
		addMedia,
		collectionLabels,
		locale,
		entryLocales,
		siteUrl,
		previewUrl,
	} = editor;

	const hasUnsavedChanges = isDirty || isBusy;
	useEffect(() => {
		onUnsavedChange?.(hasUnsavedChanges);
	}, [onUnsavedChange, hasUnsavedChanges]);

	const title = getEntryTitle(editor);

	const [confirm, setConfirm] = useState<
		"copy-field" | "delete" | "discard" | "publish-locale" | "remove-translation" | null
	>(null);
	const [isShowingChanges, setIsShowingChanges] = useState(false);
	const [isShowingHistory, setIsShowingHistory] = useState(false);
	const [isRequestingChanges, setIsRequestingChanges] = useState(false);
	const [note, setNote] = useState("");
	const reviewActions = getReviewActions(editor);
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

	const stateIntent: BadgeProps["intent"] = isPublished
		? hasDraft
			? "warning"
			: "success"
		: hasDraft
			? "secondary"
			: "outline";

	const layout = getEntryLayout(descriptor);
	const isTranslationMissing =
		isTranslatable(descriptor) && locale != null && !entryLocales.includes(locale);

	/** After the field it is derived from. */
	const idField =
		isNew && descriptor.kind === "collection"
			? {
					name: descriptor.slug.from,
					content: (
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
								description="Used in the url. Derived from the field above, unless changed. Cannot be changed later."
							/>
							<Input className="cms:font-mono" />
							<FieldError>{getIdMessage(editor)}</FieldError>
						</TextField>
					),
				}
			: undefined;

	const confirmation = getConfirmationMessage(
		confirm === "copy-field"
			? { type: "copy-field", label: copy?.label ?? "", from: copy?.from ?? "" }
			: { type: confirm ?? "delete" },
		editor,
		config.locales,
	);

	const formRef = useRef<HTMLFormElement>(null);

	function onSelectField(field: IssueField): void {
		if (field.locale != null && field.locale !== locale) {
			editor.selectLocale(field.locale);
		}

		void focusField(formRef.current!, field.path);
	}

	const isInvalid =
		status.type === "error" &&
		(status.error.code === "invalid-fields" || status.error.code === "invalid-entry");
	const issueFields = (
		<IssueFields
			fields={editor.issueFields}
			locale={locale}
			locales={config.locales}
			onSelect={onSelectField}
		/>
	);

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
		return {
			issues,
			showIssues,
			referenceOptions,
			onMediaUploaded: addMedia,
			collectionLabels,
			translation,
		};
	}, [issues, showIssues, referenceOptions, addMedia, collectionLabels, translation]);

	/** Remounts with another language, or other data, since e.g. the rich text editor keeps its own state. */
	function renderFields(fields: LayoutFields): ReactNode {
		const ownPath =
			descriptor.translatedFields != null && locale != null ? ["translations", locale] : [];

		return (
			<>
				{/* Empty for entries which only have translated sections. */}
				{!isTranslationMissing && Object.keys(fields.own).length > 0 && (
					<FieldsCard>
						<FieldsControl
							key={`${locale ?? ""}:${String(editor.version)}`}
							fields={fields.own}
							after={idField}
							path={ownPath}
							value={editor.getValue(ownPath)}
							onChange={(value) => {
								editor.setValue(ownPath, value);
							}}
						/>
					</FieldsCard>
				)}
				{Object.keys(fields.shared).length > 0 && (
					<FieldsCard>
						<div>
							<Heading level={2}>Shared content</Heading>
							<Text>
								{hasTranslations(fields.shared)
									? "The same in all languages, except for fields which show a language."
									: "The same in all languages."}
							</Text>
						</div>
						<FieldsControl
							key={editor.version}
							fields={fields.shared}
							after={idField}
							path={[]}
							value={editor.data}
							onChange={(value) => {
								editor.setValue([], value);
							}}
						/>
					</FieldsCard>
				)}
			</>
		);
	}

	const mainFields = (
		<>
			{isTranslationMissing && (
				<FieldsCard>
					{descriptor.translatedFields != null &&
						Object.hasOwn(descriptor.translatedFields, idField?.name ?? "") &&
						idField?.content}
					<MissingTranslation onAdd={editor.addTranslation} />
				</FieldsCard>
			)}
			{renderFields(layout.main)}
		</>
	);

	/**
	 * The admin ui is english-only - also for editors whose browser prefers another language, for which react aria's
	 * strings are not bundled, if the app limits them, see the readme.
	 */
	return (
		<I18nProvider locale="en-GB">
			<EditorBlocksContext value={blocks}>
				<FormContext value={context}>
					<GetValueContext value={getValue}>
						{/* Not react aria's `Form`: it renders all inputs in it again whenever it renders, i.e. on every keystroke. */}
						<form
							ref={formRef}
							/** The layout of the admin ui is wider with it. */
							data-entry-layout={layout.side != null ? "side" : undefined}
							className="cms:flex cms:flex-col cms:gap-6"
							style={
								{ "--entry-header-block-size": `${String(headerBlockSize)}px` } as CSSProperties
							}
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
											<Badge intent={stateIntent}>{getEntryStateLabel(editor)}</Badge>
											{hasDraft && review != null && <ReviewBadge status={review.status} />}
											<span aria-live="polite" className="cms:text-muted-fg">
												{status.type === "busy" && entryActionLabels[status.action]}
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
											reviewActions.canWithdraw ||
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
													{reviewActions.canApprove && (
														<MenuItem id="approve" textValue="Approve">
															<Check aria-hidden={true} />
															<MenuLabel>Approve</MenuLabel>
														</MenuItem>
													)}
													{reviewActions.canRequestChanges && (
														<MenuItem id="request-changes" textValue="Request changes">
															<MessageSquareReply aria-hidden={true} />
															<MenuLabel>Request changes</MenuLabel>
														</MenuItem>
													)}
													{reviewActions.canWithdraw && (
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
											intent={canPublish || reviewActions.canRequest ? "outline" : "primary"}
											isDisabled={isBusy}
										>
											Save draft
										</Button>
										{reviewActions.canRequest && (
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

								<ModalContent
									size="3xl"
									isOpen={isShowingHistory}
									onOpenChange={setIsShowingHistory}
								>
									{({ close }) => <EntryHistory target={target} editor={editor} close={close} />}
								</ModalContent>

								<ModalContent
									size="3xl"
									isOpen={isShowingChanges}
									onOpenChange={setIsShowingChanges}
								>
									<ModalHeader>
										<ModalTitle>Changes</ModalTitle>
										<ModalDescription>{getChangesDescription(editor)}</ModalDescription>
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
									<Note intent="danger">
										<p role="alert">{getErrorMessage(status.error, config.locales)}</p>
										{isInvalid && editor.issueFields.length > 0 && issueFields}
									</Note>
								)}

								{editor.deployment != null && (
									<Note intent={deploymentIntents[editor.deployment]}>
										<p role="status">{deploymentMessages[editor.deployment]}</p>
									</Note>
								)}

								{/* A hint, since saving an incomplete draft is fine. */}
								{editor.isIncomplete && !isInvalid && editor.issueFields.length > 0 && (
									<Note intent="info">
										<p>{getIncompleteMessage(editor)}</p>
										{issueFields}
									</Note>
								)}

								{layout.side == null ? (
									mainFields
								) : (
									<div className="cms:@container">
										<div className="cms:grid cms:grid-cols-[minmax(0,1fr)] cms:items-start cms:gap-6 cms:@4xl:grid-cols-[minmax(0,1fr)_20rem] cms:@6xl:grid-cols-[minmax(0,1fr)_24rem]">
											<div className="cms:flex cms:flex-col cms:gap-6">{mainFields}</div>
											<div className="cms:flex cms:flex-col cms:gap-6">
												{renderFields(layout.side)}
											</div>
										</div>
									</div>
								)}
							</FormPropsContext>
						</form>
					</GetValueContext>
				</FormContext>
			</EditorBlocksContext>
		</I18nProvider>
	);
}

function FieldsCard(props: { children: ReactNode }): ReactNode {
	return (
		<Card className="cms:[--gutter:--spacing(4)] cms:sm:[--gutter:--spacing(6)]">
			<CardContent className="cms:flex cms:flex-col cms:gap-6">{props.children}</CardContent>
		</Card>
	);
}
