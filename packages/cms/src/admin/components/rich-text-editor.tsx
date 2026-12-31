import type { JSONContent } from "@tiptap/core";
import {
	type Editor,
	EditorContent,
	type NodeViewProps,
	NodeViewWrapper,
	ReactNodeViewRenderer,
	useEditor,
	useEditorState,
} from "@tiptap/react";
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
import { getBlockAttributes, getBlockIssues, getBlockText } from "../../editor/rich-text-blocks.ts";
import {
	BlockEditorForm,
	BlockEditorPreview,
	BlockFormProvider,
	useBlockComponents,
} from "./block-editor.tsx";
import { FormContext } from "./field-control.tsx";
import { TextLanguageContext } from "./text-language-context.ts";
import { FieldLabel } from "./field-label.tsx";
import { IconTooltip } from "./icon-tooltip.tsx";
import type { Option } from "../../editor/options.ts";
import { type BlockStorage, createRichTextExtensions } from "../../editor/rich-text.ts";
import {
	type LinkDraft,
	type LinkError,
	type RichTextAction,
	type TableAction,
	type TextStyle,
	applyLink,
	getLinkDraft,
	getRichTextToolbar,
	getRichTextToolbarState,
	getTableActions,
	hasHeadings,
	insertBlock,
	removeLink,
	runRichTextAction,
	runTableAction,
	setTextStyle,
} from "../../editor/rich-text-toolbar.ts";
import { getRichTextValue, setRichTextValue } from "../../editor/rich-text-value.ts";
import {
	getLinkErrorMessage,
	getTextStyleLabel,
	richTextActionLabels,
	tableActionLabels,
} from "../shared/messages.ts";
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
import type { Block } from "../../schema/fields.ts";
import type { RichTextField } from "../../schema/rich-text.ts";

function useBlockNode(props: NodeViewProps) {
	const { node, extension } = props;
	const block = (extension.options as { block: Block }).block;

	const issues = useMemo(() => getBlockIssues(block, node.attrs), [block, node.attrs]);

	return { block, issues };
}

/** A block in rich text is a form of its own, whose data are the attributes of the node. */
function BlockNodeFormProvider(props: NodeViewProps & { children: ReactNode }): ReactNode {
	const { children, node, updateAttributes } = props;
	const { block, issues } = useBlockNode(props);
	const context = use(FormContext);

	return (
		<FormContext value={{ ...context, issues }}>
			<BlockFormProvider
				block={block}
				data={node.attrs}
				path={[]}
				onChange={(data) => {
					updateAttributes(getBlockAttributes(block, data));
				}}
			>
				{children}
			</BlockFormProvider>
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

	const text = getBlockText(block, node.attrs);
	const hasPreview = useBlockComponents(node.type.name).preview != null;
	const label = <span className="cms:truncate">{text === "" ? block.label : text}</span>;

	return (
		<NodeViewWrapper as="span" className="not-prose">
			<BlockNodeFormProvider {...props}>
				<Popover isOpen={isOpen} onOpenChange={setOpen}>
					<Button
						intent="outline"
						size="xs"
						aria-label={text === "" ? block.label : `${block.label}: ${text}`}
						data-selected={selected}
						data-invalid={showIssues && issues.size > 0}
						className={`${hasPreview ? "cms:border-transparent cms:whitespace-normal cms:p-0 cms:[font:inherit] cms:sm:p-0 cms:sm:[font:inherit] cms:sm:min-block-0" : "cms:mx-0.5 cms:py-0 cms:max-inline-60 cms:sm:py-0 cms:sm:min-block-6"} cms:align-baseline cms:data-[invalid=true]:border-danger-subtle-fg/70 cms:data-[selected=true]:border-primary cms:data-[selected=true]:ring-3 cms:data-[selected=true]:ring-ring/20`}
					>
						<BlockEditorPreview name={node.type.name} fallback={label} />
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
								<BlockEditorForm name={node.type.name} />
							</InlineBlockForm>
						</Dialog>
					</PopoverContent>
				</Popover>
			</BlockNodeFormProvider>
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
	const hasPreview = useBlockComponents(node.type.name).preview != null;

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
						summary={
							hasPreview ? undefined : getSummary(block.fields, node.attrs, referenceOptions)
						}
						isCollapsed={isCollapsed}
						hasErrors={showIssues && issues.size > 0}
						contentId={contentId}
						onToggle={() => {
							setCollapsed(!isCollapsed);
						}}
					/>
					<IconTooltip label={`Remove ${block.label}`}>
						<Button
							intent="plain"
							size="sq-sm"
							aria-label={`Remove ${block.label}`}
							onPress={deleteNode}
						>
							<Trash2 aria-hidden={true} />
						</Button>
					</IconTooltip>
				</div>
				<BlockNodeFormProvider {...props}>
					{isCollapsed && hasPreview && (
						<div className="cms:px-2 cms:pbs-1 cms:pbe-2">
							<BlockEditorPreview name={node.type.name} />
						</div>
					)}
					<CollapsibleContent
						id={contentId}
						isCollapsed={isCollapsed}
						className="cms:px-2 cms:pbs-4 cms:pbe-2"
					>
						<BlockEditorForm name={node.type.name} />
					</CollapsibleContent>
				</BlockNodeFormProvider>
			</div>
		</NodeViewWrapper>
	);
}

const actionIcons: Readonly<Record<RichTextAction, LucideIcon>> = {
	bold: Bold,
	italic: Italic,
	underline: Underline,
	strike: Strikethrough,
	code: Code,
	subscript: Subscript,
	superscript: Superscript,
	bulletList: List,
	orderedList: ListOrdered,
	blockquote: Quote,
	codeBlock: SquareCode,
	horizontalRule: Minus,
	undo: Undo2,
	redo: Redo2,
};

function EditorToolbar(props: {
	editor: Editor;
	field: RichTextField;
	label: string;
	className: string;
}): ReactNode {
	const { editor, field, label, className } = props;
	const toolbar = getRichTextToolbar(field);
	const state = useEditorState({
		editor,
		selector: ({ editor }) => getRichTextToolbarState(editor, field),
	});

	/** A toggle for an inline mark, or a block type, or a button for what cannot be turned off again. */
	function renderAction(action: RichTextAction): ReactNode {
		const Icon = actionIcons[action];
		const label = richTextActionLabels[action];
		const isDisabled = state.disabled[action] === true;

		if (action === "horizontalRule" || action === "undo" || action === "redo") {
			return (
				<IconTooltip key={action} label={label}>
					<Button
						intent="plain"
						size="sq-sm"
						aria-label={label}
						isDisabled={isDisabled}
						onPress={() => {
							runRichTextAction(editor, action);
						}}
					>
						<Icon aria-hidden={true} />
					</Button>
				</IconTooltip>
			);
		}

		return (
			<IconTooltip key={action} label={label}>
				<ToolbarItem
					isDisabled={isDisabled}
					aria-label={label}
					size="sq-sm"
					intent="plain"
					isSelected={state.active[action] === true}
					onChange={() => {
						runRichTextAction(editor, action);
					}}
				>
					<Icon aria-hidden={true} />
				</ToolbarItem>
			</IconTooltip>
		);
	}

	return (
		<Toolbar aria-label={`${label} formatting`} className={className}>
			{toolbar.textStyles.length > 0 && (
				<Select
					aria-label="Text style"
					isDisabled={state.isInTable}
					value={state.textStyle}
					onChange={(style) => {
						setTextStyle(editor, style as TextStyle);
					}}
					className="cms:inline-36"
				>
					<SelectTrigger className="cms:bg-bg cms:py-1 cms:sm:py-[calc(--spacing(1)-1px)]" />
					<SelectContent
						items={toolbar.textStyles.map((style) => {
							return { id: style, label: getTextStyleLabel(style) };
						})}
					>
						{(item) => <SelectItem id={item.id}>{item.label}</SelectItem>}
					</SelectContent>
				</Select>
			)}
			<ToolbarGroup aria-label="Text formatting">
				{toolbar.marks.map(renderAction)}
				{toolbar.hasLinks && (
					<LinkButton
						editor={editor}
						linkCollections={field.linkCollections}
						isActive={state.isLink}
					/>
				)}
			</ToolbarGroup>
			{toolbar.hasHistory && <ToolbarSeparator />}
			<ToolbarGroup aria-label="Blocks">
				{toolbar.nodes.map(renderAction)}
				{toolbar.hasTables && <TableMenu editor={editor} isInTable={state.isInTable} />}
				{state.blocks.length > 0 && (
					<Menu>
						<MenuTrigger className={buttonStyles({ intent: "plain", size: "sm" })}>
							<Plus aria-hidden={true} />
							Insert
							<ChevronDown aria-hidden={true} />
						</MenuTrigger>
						<MenuContent
							placement="bottom start"
							items={state.blocks}
							onAction={(type) => {
								insertBlock(editor, field, String(type));
							}}
						>
							{(item) => (
								<MenuItem id={item.name} textValue={item.label}>
									<MenuLabel>{item.label}</MenuLabel>
								</MenuItem>
							)}
						</MenuContent>
					</Menu>
				)}
			</ToolbarGroup>
			{/* With the keyboard only in compact fields, like in a text input. */}
			{toolbar.hasHistory && (
				<>
					<ToolbarSeparator />
					<ToolbarGroup aria-label="History">
						{renderAction("undo")}
						{renderAction("redo")}
					</ToolbarGroup>
				</>
			)}
		</Toolbar>
	);
}

function TableMenu(props: { editor: Editor; isInTable: boolean }): ReactNode {
	const { editor, isInTable } = props;

	return (
		<Menu>
			<IconTooltip label="Table">
				<MenuTrigger
					aria-label="Table"
					data-selected={isInTable || undefined}
					className={buttonStyles({ intent: "plain", size: "sm" })}
				>
					<TableIcon aria-hidden={true} />
					<ChevronDown aria-hidden={true} />
				</MenuTrigger>
			</IconTooltip>
			<MenuContent
				placement="bottom start"
				items={getTableActions(isInTable).map((action) => {
					return { id: action, label: tableActionLabels[action] };
				})}
				onAction={(id) => {
					runTableAction(editor, id as TableAction);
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
	const [draft, setDraft] = useState<LinkDraft>(() => getLinkDraft(editor));
	const [error, setError] = useState<LinkError>();

	const target = draft.collection ?? urlOption;
	const message = error != null ? getLinkErrorMessage(error) : undefined;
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
					setDraft(getLinkDraft(editor));
					setError(undefined);
				}
				setOpen(isOpen);
			}}
		>
			<IconTooltip label="Link">
				<ToolbarItem aria-label="Link" size="sq-sm" intent="plain" isSelected={isActive}>
					<LinkIcon aria-hidden={true} />
				</ToolbarItem>
			</IconTooltip>
			<PopoverContent placement="bottom start">
				<Dialog aria-label="Link">
					<Form
						className="cms:flex cms:flex-col cms:gap-4 cms:p-4 cms:inline-80 cms:max-inline-full"
						onSubmit={(event) => {
							event.preventDefault();
							/** React events bubble through portals, so this would also submit the form of the entry, i.e. save it. */
							event.stopPropagation();

							const linkError = applyLink(editor, draft, options);

							setError(linkError);

							if (linkError == null) {
								setOpen(false);
							}
						}}
					>
						{linkCollections.length > 0 && (
							<Select
								value={target}
								onChange={(key) => {
									setDraft({
										collection: key !== urlOption ? String(key) : undefined,
										/** Kept, in case it was only changed by mistake. */
										href: draft.href,
										entryId: undefined,
										hash: "",
									});
									setError(undefined);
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
								value={draft.href}
								onChange={(href) => {
									setDraft({ ...draft, href });
								}}
								isInvalid={error?.field === "href"}
								validationBehavior="aria"
								autoFocus={true}
							>
								<Label>Url</Label>
								<Input placeholder="https://" />
								<FieldError>{message}</FieldError>
							</TextField>
						) : (
							<ComboBox
								/** Items are only read once. */
								key={target}
								defaultItems={options}
								menuTrigger="focus"
								value={draft.entryId ?? null}
								onChange={(key) => {
									setDraft({ ...draft, entryId: key != null ? String(key) : undefined });
								}}
								isInvalid={error?.field === "entry"}
								validationBehavior="aria"
							>
								<Label>Entry</Label>
								<ComboBoxInput placeholder="Search…" />
								<FieldError>{message}</FieldError>
								<ComboBoxContent>
									{(option: Option) => <ComboBoxItem id={option.id}>{option.label}</ComboBoxItem>}
								</ComboBoxContent>
							</ComboBox>
						)}
						{target !== urlOption && hasHeadings(target) && (
							<TextField
								value={draft.hash}
								onChange={(hash) => {
									setDraft({ ...draft, hash });
								}}
								isInvalid={error?.field === "hash"}
								validationBehavior="aria"
							>
								<Label>Heading ID (optional)</Label>
								<Input />
								<Description>Links to a heading on the page, e.g. “introduction”.</Description>
								<FieldError>{message}</FieldError>
							</TextField>
						)}
						<div className="cms:flex cms:justify-end cms:gap-2">
							{isActive && (
								<Button
									intent="plain"
									size="sm"
									onPress={() => {
										removeLink(editor);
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
			const next = getRichTextValue(editor, field);

			currentValue.current = next;
			onChange(next);
		},
	});

	/** The value can also change from outside, see `setRichTextValue()`. */
	useEffect(() => {
		if (value === currentValue.current) {
			return;
		}

		currentValue.current = value;

		setRichTextValue(editor, value);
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
