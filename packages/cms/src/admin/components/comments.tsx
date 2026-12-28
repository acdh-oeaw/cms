import { MessageSquare } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";

import type { EditorTarget } from "../../editor/client.ts";
import { useComments } from "../../react/use-comments.ts";
import {
	type CommentField,
	getCommentFields,
	maxCommentLength,
} from "../../schema/comment-fields.ts";
import type { AnyCollection, AnySingleton, Locales } from "../../schema/config.ts";
import type { CommentSummary } from "../../summaries.ts";
import { formatDateTime, getErrorMessage } from "../shared/messages.ts";
import { FieldLabel } from "./field-label.tsx";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { ModalBody, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "./ui/modal.tsx";
import { Note } from "./ui/note.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./ui/select.tsx";
import { Text } from "./ui/text.tsx";
import { TextField } from "./ui/text-field.tsx";
import { Textarea } from "./ui/textarea.tsx";

/** The key of the option for the whole entry, which cannot clash with a path. */
const entryOption = "\u0000entry";

function CommentItem(props: {
	comment: CommentSummary;
	/** What the comment is about, if it still exists. */
	field: CommentField | undefined;
	locales: Locales;
	isBusy: boolean;
	onResolve: () => void;
	onReopen: () => void;
	onRemove: () => void;
	/** The focused button goes away. */
	onCancel: () => void;
}): ReactNode {
	const { comment, field, locales, isBusy, onResolve, onReopen, onRemove, onCancel } = props;
	const [isRemoving, setIsRemoving] = useState(false);
	const locale = field?.locale;

	return (
		<li className="cms:flex cms:flex-col cms:gap-2 cms:rounded-lg cms:border cms:border-border cms:p-3 cms:text-sm/6">
			<div className="cms:flex cms:flex-wrap cms:items-baseline cms:justify-between cms:gap-x-3">
				<span className="cms:font-medium">{comment.author}</span>
				<time dateTime={comment.at} className="cms:text-xs/5 cms:text-muted-fg">
					{formatDateTime(comment.at)}
				</time>
			</div>
			{comment.field != null && (
				<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2 cms:text-xs/5 cms:text-muted-fg">
					{field != null ? field.labels.join(" › ") : "About something which was removed"}
					{locale != null && <Badge intent="outline">{locales[locale]?.label ?? locale}</Badge>}
				</div>
			)}
			<p className="cms:break-words cms:whitespace-pre-wrap">{comment.text}</p>
			{comment.resolvedAt != null && (
				<p className="cms:text-xs/5 cms:text-muted-fg">
					{`Resolved by ${comment.resolvedBy ?? ""}, ${formatDateTime(comment.resolvedAt)}`}
				</p>
			)}
			{isRemoving ? (
				<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
					<span>Delete this comment?</span>
					<Button size="xs" intent="danger" isDisabled={isBusy} onPress={onRemove}>
						Delete
					</Button>
					<Button
						size="xs"
						intent="outline"
						autoFocus={true}
						onPress={() => {
							setIsRemoving(false);
							onCancel();
						}}
					>
						Cancel
					</Button>
				</div>
			) : (
				<div className="cms:flex cms:flex-wrap cms:gap-2">
					<Button
						size="xs"
						intent="outline"
						isDisabled={isBusy}
						onPress={comment.resolvedAt != null ? onReopen : onResolve}
					>
						{comment.resolvedAt != null ? "Reopen" : "Resolve"}
					</Button>
					{comment.canRemove && (
						<Button
							size="xs"
							intent="plain"
							isDisabled={isBusy}
							onPress={() => {
								setIsRemoving(true);
							}}
						>
							Delete
						</Button>
					)}
				</div>
			)}
		</li>
	);
}

/** A button which shows how many comments are open, and opens a dialog with all of them. */
export function Comments(props: {
	target: EditorTarget;
	descriptor: AnyCollection | AnySingleton;
	/** What is edited, for the labels of sections. */
	data: unknown;
	locales: Locales;
	/** The language which is edited: new comments can be about its fields. */
	locale: string | undefined;
}): ReactNode {
	const { target, descriptor, data, locales, locale } = props;
	const { comments = [], isBusy, error, ...actions } = useComments(target);
	const [isOpen, setIsOpen] = useState(false);
	const [showResolved, setShowResolved] = useState(false);
	/** Kept when the dialog is closed, e.g. to look something up. */
	const [text, setText] = useState("");
	const [selectedPath, setSelectedPath] = useState<string>();

	/** Only while they are shown, since `data` changes on every keystroke. */
	const commentFields = useMemo(
		() => (isOpen ? getCommentFields(descriptor, data) : []),
		[isOpen, descriptor, data],
	);
	const options = commentFields.filter((field) => field.locale == null || field.locale === locale);
	/** Not one of another language, or a section which was removed since. */
	const path = options.some((option) => option.path === selectedPath) ? selectedPath : undefined;

	const open = comments.filter((comment) => comment.resolvedAt == null);
	const resolved = comments.filter((comment) => comment.resolvedAt != null);

	/** Buttons go away with what they change, and without any focus, the dialog would not close with Escape. */
	const contentRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLTextAreaElement>(null);

	function focusContent(): void {
		contentRef.current?.focus({ preventScroll: true });
	}

	function renderList(items: ReadonlyArray<CommentSummary>, label: string): ReactNode {
		return (
			<ul aria-label={label} className="cms:flex cms:flex-col cms:gap-3">
				{items.map((comment) => (
					<CommentItem
						key={comment.id}
						comment={comment}
						field={commentFields.find((field) => field.path === comment.field)}
						locales={locales}
						isBusy={isBusy}
						onResolve={() => {
							void actions.resolve(comment.id).then(focusContent);
						}}
						onReopen={() => {
							void actions.reopen(comment.id).then(focusContent);
						}}
						onRemove={() => {
							void actions.remove(comment.id).then(focusContent);
						}}
						onCancel={focusContent}
					/>
				))}
			</ul>
		);
	}

	return (
		<>
			<Button
				intent="plain"
				onPress={() => {
					setIsOpen(true);
					void actions.load();
				}}
			>
				<MessageSquare aria-hidden={true} />
				Comments
				{open.length > 0 && (
					<Badge intent="secondary">
						{open.length}
						<span className="cms:sr-only"> open</span>
					</Badge>
				)}
			</Button>
			<ModalContent size="xl" isOpen={isOpen} onOpenChange={setIsOpen}>
				<ModalHeader>
					<ModalTitle>Comments</ModalTitle>
					<ModalDescription>
						For everyone who can edit. They stay when the entry is published, but are not shown on
						the website.
					</ModalDescription>
				</ModalHeader>
				<ModalBody className="cms:pbe-6">
					<div
						ref={contentRef}
						tabIndex={-1}
						className="cms:flex cms:flex-col cms:gap-6 cms:outline-hidden"
					>
						{error != null && (
							<Note intent="danger" role="alert">
								{getErrorMessage(error)}
							</Note>
						)}
						{open.length > 0
							? renderList(open, "Open comments")
							: error == null && <Text>No open comments.</Text>}
						<div className="cms:flex cms:flex-col cms:gap-4">
							<Select
								value={path ?? entryOption}
								onChange={(key) => {
									setSelectedPath(key === entryOption ? undefined : String(key));
								}}
							>
								<FieldLabel label="About" />
								<SelectTrigger />
								<SelectContent>
									<SelectItem id={entryOption}>The whole entry</SelectItem>
									{options.map((option) => (
										<SelectItem key={option.path} id={option.path}>
											{option.labels.join(" › ")}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<TextField value={text} onChange={setText} maxLength={maxCommentLength}>
								<FieldLabel label="New comment" />
								<Textarea ref={inputRef} />
							</TextField>
							<Button
								className="cms:self-start"
								isDisabled={isBusy || text.trim() === ""}
								onPress={() => {
									void actions.add({ text, field: path }).then((isSaved) => {
										if (isSaved) {
											setText("");
											inputRef.current?.focus();
										}
									});
								}}
							>
								Add comment
							</Button>
						</div>
						{resolved.length > 0 && (
							<div className="cms:flex cms:flex-col cms:gap-3">
								<Button
									intent="plain"
									size="sm"
									className="cms:self-start"
									aria-expanded={showResolved}
									onPress={() => {
										setShowResolved(!showResolved);
									}}
								>
									{`${showResolved ? "Hide" : "Show"} resolved (${String(resolved.length)})`}
								</Button>
								{showResolved && renderList(resolved, "Resolved comments")}
							</div>
						)}
					</div>
				</ModalBody>
			</ModalContent>
		</>
	);
}
