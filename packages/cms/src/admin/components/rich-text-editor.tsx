import { Extension, type Extensions, type JSONContent, Node, createDocument } from "@tiptap/core";
import { Code as CodeExtension } from "@tiptap/extension-code";
import { Subscript as SubscriptExtension } from "@tiptap/extension-subscript";
import { Superscript as SuperscriptExtension } from "@tiptap/extension-superscript";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Selection, TextSelection } from "@tiptap/pm/state";
import {
	type Editor,
	EditorContent,
	type NodeViewProps,
	NodeViewWrapper,
	ReactNodeViewRenderer,
	useEditor,
	useEditorState,
} from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import {
	Bold,
	ChevronDown,
	Code,
	GripVertical,
	Italic,
	Link as LinkIcon,
	List,
	ListOrdered,
	type LucideIcon,
	Minus,
	Plus,
	Quote,
	Redo2,
	SquareCode,
	Strikethrough,
	Subscript,
	Superscript,
	Table as TableIcon,
	Trash2,
	Underline,
	Undo2,
} from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	use,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { Form } from "react-aria-components/Form";

import { CollapseButton, CollapsibleContent } from "./collapsible.tsx";
import { getSummary, isCompactField } from "../../editor/items.ts";
import { groupIssues, validate } from "../../editor/form.ts";
import { FieldsControl, FormContext } from "./field-control.tsx";
import { TextLanguageContext } from "./text-language-context.ts";
import { FieldLabel } from "./field-label.tsx";
import type { Option } from "../../editor/options.ts";
import { type BlockStorage, createRichTextExtensions } from "../../editor/rich-text.ts";
import { Button, buttonStyles } from "./ui/button.tsx";
import { ComboBox, ComboBoxContent, ComboBoxInput, ComboBoxItem } from "./ui/combo-box.tsx";
import { Dialog } from "./ui/dialog.tsx";
import { Description, FieldError, Label } from "./ui/field.tsx";
import { Input } from "./ui/input.tsx";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "./ui/menu.tsx";
import { Popover, PopoverContent } from "./ui/popover.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./ui/select.tsx";
import { TextField } from "./ui/text-field.tsx";
import { Text } from "./ui/text.tsx";
import { Toolbar, ToolbarGroup, ToolbarItem, ToolbarSeparator } from "./ui/toolbar.tsx";
import { mediaCollectionName } from "../../shared/media-collection.ts";
import type { Block } from "../../schema/fields.ts";
import {
	type RichTextDocument,
	type RichTextField,
	type RichTextMarkType,
	createEntryLink,
	getCustomNodes,
	hasRichTextContent,
	isAllowedLink,
	isSafeHref,
	parseEntryLink,
} from "../../schema/rich-text.ts";
import { extractText } from "../../shared/text.ts";

function useBlockNode(props: NodeViewProps) {
	const { node, extension } = props;
	const block = (extension.options as { block: Block }).block;

	/** Validated here, since issue paths from the whole document cannot be mapped back to a node. */
	const issues = useMemo(
		() => groupIssues(validate(block.schema, node.attrs)),
		[block, node.attrs],
	);

	return { block, issues };
}

function BlockFields(props: NodeViewProps): ReactNode {
	const { node, updateAttributes } = props;
	const { block, issues } = useBlockNode(props);
	const context = use(FormContext);

	return (
		<FormContext value={{ ...context, issues }}>
			<FieldsControl
				fields={block.fields}
				path={[]}
				value={node.attrs}
				onChange={(attrs) => {
					/** Attributes are merged, so cleared optional fields, which are left out of the value, must be reset. */
					const cleared = Object.keys(block.fields).map((name) => [name, undefined]);

					updateAttributes({
						...Object.fromEntries(cleared),
						...(attrs as Record<string, unknown>),
					});
				}}
			/>
		</FormContext>
	);
}

function InlineBlockForm(props: {
	children: ReactNode;
	onRemove: () => void;
	onClose: () => void;
}): ReactNode {
	const { children, onRemove, onClose } = props;
	const ref = useRef<HTMLFormElement>(null);

	/** The dialog would otherwise focus itself, instead of the first field. */
	useEffect(() => {
		ref.current
			?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, .ProseMirror")
			?.focus();
	}, []);

	return (
		<Form
			ref={ref}
			className="cms:flex cms:flex-col cms:gap-4 cms:p-4 cms:inline-96 cms:max-inline-full"
			validationBehavior="aria"
			onSubmit={(event) => {
				event.preventDefault();
				/** See `LinkButton`. */
				event.stopPropagation();
				onClose();
			}}
		>
			{children}
			<div className="cms:flex cms:justify-end cms:gap-2">
				<Button intent="plain" size="sm" onPress={onRemove}>
					Remove
				</Button>
				<Button type="submit" size="sm">
					Done
				</Button>
			</div>
		</Form>
	);
}

function InlineBlockNodeView(props: NodeViewProps): ReactNode {
	const { node, deleteNode, editor, extension, getPos, selected } = props;
	const { block, issues } = useBlockNode(props);
	const { showIssues } = use(FormContext);
	const storage = extension.storage as BlockStorage;
	const [isOpen, setOpen] = useState(storage.openNext);

	useEffect(() => {
		storage.openNext = false;
	}, [storage]);

	/** The first text in the block, e.g. the label of a button, or the start of a footnote. */
	const text = extractText(block.fields, node.attrs).split("\n")[0]!;

	return (
		<NodeViewWrapper as="span" className="not-prose">
			<Popover isOpen={isOpen} onOpenChange={setOpen}>
				<Button
					intent="outline"
					size="xs"
					aria-label={text === "" ? block.label : `${block.label}: ${text}`}
					data-selected={selected}
					data-invalid={showIssues && issues.size > 0}
					className="cms:mx-0.5 cms:py-0 cms:align-baseline cms:max-inline-60 cms:sm:py-0 cms:sm:min-block-6 cms:data-[invalid=true]:border-danger-subtle-fg/70 cms:data-[selected=true]:border-primary cms:data-[selected=true]:ring-3 cms:data-[selected=true]:ring-ring/20"
				>
					<span className="cms:truncate">{text === "" ? block.label : text}</span>
				</Button>
				<PopoverContent
					placement="bottom start"
					className="cms:max-inline-none"
					/** The toolbar of a rich text field in the form would otherwise leave space for the header of the page. */
					style={{ "--entry-header-block-size": "calc(var(--spacing) * -14)" } as CSSProperties}
				>
					<Dialog aria-label={block.label}>
						<InlineBlockForm
							onRemove={() => {
								deleteNode();
								editor.commands.focus();
							}}
							onClose={() => {
								setOpen(false);
								/** Continue to write after the block. */
								editor.commands.focus((getPos() ?? 0) + node.nodeSize);
							}}
						>
							<BlockFields {...props} />
						</InlineBlockForm>
					</Dialog>
				</PopoverContent>
			</Popover>
		</NodeViewWrapper>
	);
}

function BlockNodeView(props: NodeViewProps): ReactNode {
	const { deleteNode, extension, node, selected } = props;
	const { block, issues } = useBlockNode(props);
	const { referenceOptions, showIssues } = use(FormContext);
	const storage = extension.storage as BlockStorage;
	/** Collapsed at first, so that the text around blocks can be read, unless it was just inserted. */
	const [isCollapsed, setCollapsed] = useState(!storage.openNext);
	const contentId = useId();

	useEffect(() => {
		storage.openNext = false;
	}, [storage]);

	return (
		<NodeViewWrapper
			/** The form is in English, unlike the text around it. */
			lang="en-GB"
			dir="ltr"
			data-selected={selected}
			className="not-prose cms:my-4 cms:rounded-lg cms:border cms:border-border cms:bg-muted/50 cms:p-2 cms:data-[selected=true]:border-primary cms:data-[selected=true]:ring-3 cms:data-[selected=true]:ring-ring/20"
		>
			<div contentEditable={false} suppressContentEditableWarning={true}>
				<div className="cms:flex cms:items-center cms:gap-1">
					<span
						data-drag-handle=""
						className="cms:flex cms:shrink-0 cms:cursor-grab cms:items-center cms:justify-center cms:text-muted-fg cms:block-8 cms:inline-6"
					>
						<GripVertical aria-hidden={true} className="cms:block-4 cms:inline-4" />
					</span>
					<CollapseButton
						label={block.label}
						summary={getSummary(block.fields, node.attrs, referenceOptions)}
						isCollapsed={isCollapsed}
						hasErrors={showIssues && issues.size > 0}
						contentId={contentId}
						onToggle={() => {
							setCollapsed(!isCollapsed);
						}}
					/>
					<Button
						intent="plain"
						size="sq-sm"
						aria-label={`Remove ${block.label}`}
						onPress={deleteNode}
					>
						<Trash2 aria-hidden={true} />
					</Button>
				</div>
				<CollapsibleContent
					id={contentId}
					isCollapsed={isCollapsed}
					className="cms:px-2 cms:pbs-4 cms:pbe-2"
				>
					<BlockFields {...props} />
				</CollapsibleContent>
			</div>
		</NodeViewWrapper>
	);
}

const markButtons: Record<
	Exclude<RichTextMarkType, "link">,
	{ label: string; icon: LucideIcon }
> = {
	bold: { label: "Bold", icon: Bold },
	italic: { label: "Italic", icon: Italic },
	underline: { label: "Underline", icon: Underline },
	strike: { label: "Strikethrough", icon: Strikethrough },
	code: { label: "Code", icon: Code },
	subscript: { label: "Subscript", icon: Subscript },
	superscript: { label: "Superscript", icon: Superscript },
};

/** A toggle for an inline mark, or a block type. */
function toggle(
	key: string,
	name: string,
	Icon: LucideIcon,
	isSelected: boolean,
	onChange: () => void,
	isDisabled = false,
): ReactNode {
	return (
		<ToolbarItem
			isDisabled={isDisabled}
			key={key}
			aria-label={name}
			size="sq-sm"
			intent="plain"
			isSelected={isSelected}
			onChange={onChange}
		>
			<Icon aria-hidden={true} />
		</ToolbarItem>
	);
}

function EditorToolbar(props: {
	editor: Editor;
	field: RichTextField;
	label: string;
	className: string;
}): ReactNode {
	const { editor, field, label, className } = props;
	const isCompact = isCompactField(field);
	const nodes = new Set(field.nodes);

	const state = useEditorState({
		editor,
		selector({ editor }) {
			const level = field.headingLevels.find((level) => editor.isActive("heading", { level }));

			return {
				marks: Object.fromEntries(field.marks.map((mark) => [mark, editor.isActive(mark)])),
				textStyle: level != null ? `heading-${String(level)}` : "paragraph",
				bulletList: editor.isActive("bulletList"),
				orderedList: editor.isActive("orderedList"),
				blockquote: editor.isActive("blockquote"),
				codeBlock: editor.isActive("codeBlock"),
				/** Cells only have text, so everything else is turned off in them. */
				isInTable: editor.isActive("table"),
				canUndo: editor.can().undo(),
				canRedo: editor.can().redo(),
			};
		},
	});

	const textStyles = [
		{ id: "paragraph", label: "Paragraph" },
		...field.headingLevels.map((level) => {
			return { id: `heading-${String(level)}`, label: `Heading ${String(level)}` };
		}),
	];

	const blocks = Object.entries(state.isInTable ? field.inlineBlocks : getCustomNodes(field));

	return (
		<Toolbar aria-label={`${label} formatting`} className={className}>
			{nodes.has("heading") && (
				<Select
					aria-label="Text style"
					isDisabled={state.isInTable}
					value={state.textStyle}
					onChange={(style) => {
						const chain = editor.chain().focus();
						const level = Number(String(style).replace("heading-", "")) as 1 | 2 | 3 | 4 | 5 | 6;
						(style === "paragraph" ? chain.setParagraph() : chain.setHeading({ level })).run();
					}}
					className="cms:inline-36"
				>
					<SelectTrigger className="cms:bg-bg cms:py-1 cms:sm:py-[calc(--spacing(1)-1px)]" />
					<SelectContent items={textStyles}>
						{(item) => <SelectItem id={item.id}>{item.label}</SelectItem>}
					</SelectContent>
				</Select>
			)}
			<ToolbarGroup aria-label="Text formatting">
				{field.marks
					.filter((mark) => mark !== "link")
					.map((mark) => {
						const { label: name, icon } = markButtons[mark];

						return toggle(mark, name, icon, state.marks[mark] === true, () => {
							editor.chain().focus().toggleMark(mark).run();
						});
					})}
				{field.marks.includes("link") && (
					<LinkButton
						editor={editor}
						linkCollections={field.linkCollections}
						isActive={state.marks.link === true}
					/>
				)}
			</ToolbarGroup>
			{!isCompact && <ToolbarSeparator />}
			<ToolbarGroup aria-label="Blocks">
				{nodes.has("bulletList") &&
					toggle(
						"bulletList",
						"Bulleted list",
						List,
						state.bulletList,
						() => {
							editor.chain().focus().toggleBulletList().run();
						},
						state.isInTable,
					)}
				{nodes.has("orderedList") &&
					toggle(
						"orderedList",
						"Numbered list",
						ListOrdered,
						state.orderedList,
						() => {
							editor.chain().focus().toggleOrderedList().run();
						},
						state.isInTable,
					)}
				{nodes.has("blockquote") &&
					toggle(
						"blockquote",
						"Quote",
						Quote,
						state.blockquote,
						() => {
							editor.chain().focus().toggleBlockquote().run();
						},
						state.isInTable,
					)}
				{nodes.has("codeBlock") &&
					toggle(
						"codeBlock",
						"Code block",
						SquareCode,
						state.codeBlock,
						() => {
							editor.chain().focus().toggleCodeBlock().run();
						},
						state.isInTable,
					)}
				{nodes.has("horizontalRule") && (
					<Button
						intent="plain"
						size="sq-sm"
						aria-label="Horizontal rule"
						isDisabled={state.isInTable}
						onPress={() => {
							editor.chain().focus().setHorizontalRule().run();
						}}
					>
						<Minus aria-hidden={true} />
					</Button>
				)}
				{nodes.has("table") && <TableMenu editor={editor} isInTable={state.isInTable} />}
				{blocks.length > 0 && (
					<Menu>
						<MenuTrigger className={buttonStyles({ intent: "plain", size: "sm" })}>
							<Plus aria-hidden={true} />
							Insert
							<ChevronDown aria-hidden={true} />
						</MenuTrigger>
						<MenuContent
							placement="bottom start"
							items={blocks.map(([type, block]) => {
								return { id: type, label: block.label };
							})}
							onAction={(type) => {
								const name = String(type);
								const block = getCustomNodes(field)[name]!;

								(editor.storage as unknown as Record<string, BlockStorage>)[name]!.openNext = true;

								editor
									.chain()
									.focus()
									.insertContent({ type: name, attrs: block.defaultValue() })
									.run();
							}}
						>
							{(item) => (
								<MenuItem id={item.id} textValue={item.label}>
									<MenuLabel>{item.label}</MenuLabel>
								</MenuItem>
							)}
						</MenuContent>
					</Menu>
				)}
			</ToolbarGroup>
			{/* With the keyboard only in compact fields, like in a text input. */}
			{!isCompact && (
				<>
					<ToolbarSeparator />
					<ToolbarGroup aria-label="History">
						<Button
							intent="plain"
							size="sq-sm"
							aria-label="Undo"
							isDisabled={!state.canUndo}
							onPress={() => {
								editor.chain().focus().undo().run();
							}}
						>
							<Undo2 aria-hidden={true} />
						</Button>
						<Button
							intent="plain"
							size="sq-sm"
							aria-label="Redo"
							isDisabled={!state.canRedo}
							onPress={() => {
								editor.chain().focus().redo().run();
							}}
						>
							<Redo2 aria-hidden={true} />
						</Button>
					</ToolbarGroup>
				</>
			)}
		</Toolbar>
	);
}

/** Deleting the only row, or column, deletes the table. */
const tableActions: ReadonlyArray<{ id: string; label: string; run: (editor: Editor) => void }> = [
	{ id: "row-above", label: "Add row above", run: (editor) => editor.commands.addRowBefore() },
	{ id: "row-below", label: "Add row below", run: (editor) => editor.commands.addRowAfter() },
	{
		id: "column-before",
		label: "Add column before",
		run: (editor) => editor.commands.addColumnBefore(),
	},
	{
		id: "column-after",
		label: "Add column after",
		run: (editor) => editor.commands.addColumnAfter(),
	},
	{
		id: "header-row",
		label: "Turn header row on or off",
		run: (editor) => editor.commands.toggleHeaderRow(),
	},
	{
		id: "header-column",
		label: "Turn header column on or off",
		run: (editor) => editor.commands.toggleHeaderColumn(),
	},
	{
		id: "delete-row",
		label: "Delete row",
		run: (editor) => editor.commands.deleteRow() || editor.commands.deleteTable(),
	},
	{
		id: "delete-column",
		label: "Delete column",
		run: (editor) => editor.commands.deleteColumn() || editor.commands.deleteTable(),
	},
	{ id: "delete-table", label: "Delete table", run: (editor) => editor.commands.deleteTable() },
];

const insertTableActions: typeof tableActions = [
	{ id: "insert", label: "Insert table", run: (editor) => editor.commands.insertTable() },
];

function TableMenu(props: { editor: Editor; isInTable: boolean }): ReactNode {
	const { editor, isInTable } = props;
	const actions = isInTable ? tableActions : insertTableActions;

	return (
		<Menu>
			<MenuTrigger
				aria-label="Table"
				data-selected={isInTable || undefined}
				className={buttonStyles({ intent: "plain", size: "sm" })}
			>
				<TableIcon aria-hidden={true} />
				<ChevronDown aria-hidden={true} />
			</MenuTrigger>
			<MenuContent
				placement="bottom start"
				items={actions}
				onAction={(id) => {
					editor.commands.focus();
					actions.find((action) => action.id === id)!.run(editor);
				}}
			>
				{(item) => (
					<MenuItem id={item.id} textValue={item.label}>
						<MenuLabel>{item.label}</MenuLabel>
					</MenuItem>
				)}
			</MenuContent>
		</Menu>
	);
}

/** The option for a url in the select for what to link to, which cannot clash with the name of a collection. */
const urlOption = "\u0000url";

function LinkButton(props: {
	editor: Editor;
	linkCollections: ReadonlyArray<string>;
	isActive: boolean;
}): ReactNode {
	const { editor, linkCollections, isActive } = props;
	const { referenceOptions, collectionLabels } = use(FormContext);
	const [isOpen, setOpen] = useState(false);
	const [target, setTarget] = useState(urlOption);
	const [href, setHref] = useState("");
	const [entryId, setEntryId] = useState<string>();
	const [hash, setHash] = useState("");
	const [error, setError] = useState<string>();
	const [hashError, setHashError] = useState<string>();

	const options = referenceOptions[target] ?? [];
	const targets = [
		{ id: urlOption, label: "Url" },
		...linkCollections.map((name) => {
			return { id: name, label: collectionLabels[name] ?? name };
		}),
	];

	return (
		<Popover
			isOpen={isOpen}
			onOpenChange={(isOpen) => {
				if (isOpen) {
					const href = (editor.getAttributes("link") as { href?: string }).href ?? "";
					const entry = parseEntryLink(href);

					setTarget(entry?.collection ?? urlOption);
					setEntryId(entry?.id);
					setHash(entry?.hash ?? "");
					setHref(entry != null ? "" : href);
					setError(undefined);
					setHashError(undefined);
				}
				setOpen(isOpen);
			}}
		>
			<ToolbarItem aria-label="Link" size="sq-sm" intent="plain" isSelected={isActive}>
				<LinkIcon aria-hidden={true} />
			</ToolbarItem>
			<PopoverContent placement="bottom start">
				<Dialog aria-label="Link">
					<Form
						className="cms:flex cms:flex-col cms:gap-4 cms:p-4 cms:inline-80 cms:max-inline-full"
						onSubmit={(event) => {
							event.preventDefault();
							/** React events bubble through portals, so this would also submit the form of the entry, i.e. save it. */
							event.stopPropagation();
							setError(undefined);
							setHashError(undefined);
							let url = href.trim();
							/** Inserted if no text is selected. */
							let text = url;

							if (target === urlOption) {
								if (!isSafeHref(url)) {
									setError("Enter an http(s), mailto, tel, or relative url.");
									return;
								}
							} else {
								const entry = options.find((option) => option.id === entryId);

								if (entry == null) {
									setError("Choose an entry.");
									return;
								}

								const id = hash.trim().replace(/^#/, "");

								if (/[\s#]/.test(id)) {
									setHashError("Enter an ID without spaces.");
									return;
								}

								url = createEntryLink({
									collection: target,
									id: entry.id,
									hash: id !== "" ? id : undefined,
								});
								text = entry.label;
							}

							const chain = editor.chain().focus().extendMarkRange("link");

							if (editor.state.selection.empty && !isActive) {
								chain
									.insertContent({
										type: "text",
										text,
										marks: [{ type: "link", attrs: { href: url } }],
									})
									.run();
							} else {
								chain.setLink({ href: url }).run();
							}

							setOpen(false);
						}}
					>
						{linkCollections.length > 0 && (
							<Select
								value={target}
								onChange={(key) => {
									setTarget(String(key));
									setEntryId(undefined);
									setHash("");
									setError(undefined);
									setHashError(undefined);
								}}
							>
								<Label>Link to</Label>
								<SelectTrigger />
								<SelectContent items={targets}>
									{(item) => <SelectItem id={item.id}>{item.label}</SelectItem>}
								</SelectContent>
							</Select>
						)}
						{target === urlOption ? (
							<TextField
								value={href}
								onChange={setHref}
								isInvalid={error != null}
								validationBehavior="aria"
								autoFocus={true}
							>
								<Label>Url</Label>
								<Input placeholder="https://" />
								<FieldError>{error}</FieldError>
							</TextField>
						) : (
							<ComboBox
								/** Items are only read once. */
								key={target}
								defaultItems={options}
								menuTrigger="focus"
								value={entryId ?? null}
								onChange={(key) => {
									setEntryId(key != null ? String(key) : undefined);
								}}
								isInvalid={error != null}
								validationBehavior="aria"
							>
								<Label>Entry</Label>
								<ComboBoxInput placeholder="Search…" />
								<FieldError>{error}</FieldError>
								<ComboBoxContent>
									{(option: Option) => <ComboBoxItem id={option.id}>{option.label}</ComboBoxItem>}
								</ComboBoxContent>
							</ComboBox>
						)}
						{target !== urlOption && target !== mediaCollectionName && (
							<TextField
								value={hash}
								onChange={setHash}
								isInvalid={hashError != null}
								validationBehavior="aria"
							>
								<Label>Heading ID (optional)</Label>
								<Input />
								<Description>Links to a heading on the page, e.g. “introduction”.</Description>
								<FieldError>{hashError}</FieldError>
							</TextField>
						)}
						<div className="cms:flex cms:justify-end cms:gap-2">
							{isActive && (
								<Button
									intent="plain"
									size="sm"
									onPress={() => {
										editor.chain().focus().extendMarkRange("link").unsetLink().run();
										setOpen(false);
									}}
								>
									Remove link
								</Button>
							)}
							<Button type="submit" size="sm">
								Apply
							</Button>
						</div>
					</Form>
				</Dialog>
			</PopoverContent>
		</Popover>
	);
}

export function RichTextEditor(props: {
	field: RichTextField;
	value: unknown;
	onChange: (value: unknown) => void;
	errors: ReadonlyArray<string>;
}): ReactNode {
	const { field, value, onChange, errors } = props;
	const language = use(TextLanguageContext);
	const labelId = useId();
	const errorId = useId();
	const isCompact = isCompactField(field);
	const hasCompactToolbar =
		isCompact && (field.marks.length > 0 || Object.keys(field.inlineBlocks).length > 0);
	/** The toolbar of a compact field is added on first use, and then only hidden, since its popovers are anchored to it. */
	const [toolbar, setToolbar] = useState<"none" | "hidden" | "visible">("none");
	/** The value last read from, or reported by, the editor. */
	const currentValue = useRef(value);

	const editor = useEditor({
		/** Editors are only rendered in the browser, but tiptap assumes otherwise when it detects next.js. */
		immediatelyRender: true,
		extensions: useMemo(
			() =>
				createRichTextExtensions(field, {
					block: ReactNodeViewRenderer(BlockNodeView),
					inlineBlock: ReactNodeViewRenderer(InlineBlockNodeView),
				}),
			[field],
		),
		/** The editor owns the document afterwards, and reports changes via `onUpdate`. See below for other changes. */
		content: value as JSONContent,
		editorProps: {
			attributes: {
				"aria-labelledby": labelId,
				...language,
				...(errors.length > 0 ? { "aria-invalid": "true", "aria-describedby": errorId } : {}),
				class: `cms:prose cms:max-w-none cms:outline-none ${isCompact ? "cms:px-3 cms:py-1.5 cms:sm:text-sm/6" : "cms:min-h-48 cms:px-4 cms:py-3"}`,
			},
		},
		onUpdate({ editor }) {
			const document = editor.getJSON() as RichTextDocument;

			const next = field.optional === true && !hasRichTextContent(document) ? undefined : document;

			currentValue.current = next;
			onChange(next);
		},
	});

	/**
	 * The value can also change from outside, e.g. in a block of another editor, when a change is undone there. This is
	 * not a step in the history of this editor, and not reported back, which would discard what can be redone.
	 */
	useEffect(() => {
		if (value === currentValue.current) {
			return;
		}

		currentValue.current = value;

		const content = (value ?? null) as JSONContent | null;

		/** Keeps the selection when only the object is a different one. */
		if (!createDocument(content, editor.schema).eq(editor.state.doc)) {
			editor
				.chain()
				.setMeta("addToHistory", false)
				.setContent(content, { emitUpdate: false })
				.run();
		}
	}, [editor, value]);

	return (
		<div
			className="cms:relative cms:flex cms:flex-col cms:gap-1"
			/** React events bubble through portals, so the toolbar also stays while e.g. the popover for links is open. */
			onFocus={() => {
				if (hasCompactToolbar) {
					setToolbar("visible");
				}
			}}
			onBlur={(event) => {
				if (hasCompactToolbar && !event.currentTarget.contains(event.relatedTarget)) {
					setToolbar("hidden");
				}
			}}
		>
			<FieldLabel
				label={field.label}
				description={field.description}
				isOptional={field.optional}
				labelId={labelId}
				elementType="span"
			/>
			{hasCompactToolbar && toolbar !== "none" && (
				<EditorToolbar
					editor={editor}
					field={field}
					label={field.label}
					/** Next to the label, so that nothing moves when it is shown. */
					className={`cms:absolute cms:-inset-bs-1.5 cms:inset-e-0 cms:flex cms:gap-1 cms:rounded-md cms:bg-bg cms:p-0 cms:inset-ring-0 ${toolbar === "hidden" ? "cms:invisible" : ""}`}
				/>
			)}
			<div
				className={`cms:mbs-1 cms:overflow-clip cms:rounded-lg cms:border cms:transition cms:has-[.ProseMirror-focused]:border-ring/70 cms:has-[.ProseMirror-focused]:ring-3 cms:has-[.ProseMirror-focused]:ring-ring/20 ${errors.length > 0 ? "cms:border-danger-subtle-fg/70" : "cms:border-input"}`}
			>
				{!isCompact && (
					<EditorToolbar
						editor={editor}
						field={field}
						label={field.label}
						className="cms:sticky cms:inset-bs-[calc(--spacing(14)+var(--entry-header-block-size,0px))] cms:z-10 cms:flex cms:flex-wrap cms:gap-1 cms:rounded-none cms:border-be cms:border-border cms:bg-bg cms:bg-linear-to-b cms:from-muted/50 cms:to-muted/50 cms:p-1 cms:inset-ring-0 cms:inline-full cms:md:inset-bs-(--entry-header-block-size,0px)"
					/>
				)}
				<EditorContent editor={editor} />
			</div>
			{errors.length > 0 && (
				<Text id={errorId} className="cms:mbs-1 cms:text-danger-subtle-fg">
					{errors.join(" ")}
				</Text>
			)}
		</div>
	);
}
