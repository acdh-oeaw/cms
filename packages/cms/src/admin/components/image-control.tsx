import { FileText, ImageIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";

import { getContentTypeLabel, isImage } from "../../shared/content-types.ts";
import { tv } from "./ui/class-names.ts";
import { FieldLabel } from "./field-label.tsx";
import { MediaUploader } from "./media-uploader.tsx";
import type { Option } from "../../editor/options.ts";
import { Button } from "./ui/button.tsx";
import {
	Modal,
	ModalBody,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from "./ui/modal.tsx";
import { SearchField, SearchInput } from "./ui/search-field.tsx";
import { Text } from "./ui/text.tsx";

function Thumbnail(props: { option: Option; className?: string }): ReactNode {
	const { option, className = "cms:size-24" } = props;

	return option.thumbnailUrl != null ? (
		<img
			src={option.thumbnailUrl}
			alt=""
			className={`${className} cms:rounded-md cms:bg-muted cms:object-contain`}
		/>
	) : (
		<span
			className={`${className} cms:flex cms:flex-col cms:items-center cms:justify-center cms:gap-1 cms:rounded-md cms:bg-muted cms:text-xs cms:text-muted-fg cms:uppercase`}
		>
			<FileText aria-hidden={true} className="cms:block-5 cms:inline-5" />
			{getContentTypeLabel(option.contentType)}
		</span>
	);
}

/**
 * The media library uses react aria's `ListBox` directly: intent ui's list box items are styled as rows of a dropdown,
 * not as tiles of a grid.
 */
const optionStyles = tv({
	base: "cms:flex cms:cursor-default cms:flex-col cms:items-center cms:gap-2 cms:rounded-lg cms:border cms:p-2 cms:text-xs cms:text-fg cms:-outline-offset-2 cms:outline-ring",
	variants: {
		isSelected: {
			false: "cms:border-border cms:hover:bg-muted",
			true: "cms:border-primary cms:bg-primary-subtle cms:ring-1 cms:ring-primary",
		},
		isFocusVisible: {
			true: "cms:outline-2",
		},
	},
});

export function ImageControl(props: {
	label: string;
	description?: string;
	isOptional?: boolean;
	errors: ReadonlyArray<string>;
	value: string;
	onChange: (value: string) => void;
	options: ReadonlyArray<Option>;
}): ReactNode {
	const { label, description, isOptional, errors, value, onChange } = props;
	/** Uploaded while the editor is open, so not part of the options loaded with the page. */
	const [uploaded, setUploaded] = useState<Array<Option>>([]);
	const [query, setQuery] = useState("");
	const [isOpen, setOpen] = useState(false);
	const labelId = useId();
	const descriptionId = useId();

	const options = [...uploaded, ...props.options];
	const selected = options.find((option) => option.id === value);
	const visible = options.filter(
		(option) =>
			isImage(option.contentType) &&
			option.label.toLowerCase().includes(query.trim().toLowerCase()),
	);

	return (
		<div
			role="group"
			aria-labelledby={labelId}
			aria-describedby={description != null ? descriptionId : undefined}
			className="cms:flex cms:flex-col cms:gap-1"
		>
			<FieldLabel
				label={label}
				description={description}
				isOptional={isOptional}
				labelId={labelId}
				descriptionId={descriptionId}
				elementType="span"
			/>
			<div
				className={`cms:mbs-1 cms:flex cms:items-center cms:gap-4 cms:rounded-lg cms:border cms:p-2 ${errors.length > 0 ? "cms:border-danger-subtle-fg/70" : "cms:border-input"}`}
			>
				{selected != null ? (
					<>
						<Thumbnail option={selected} className="cms:block-16 cms:inline-16" />
						<span className="cms:flex-1 cms:truncate cms:text-sm/6 cms:text-fg cms:min-inline-0">
							{selected.label}
						</span>
					</>
				) : (
					<span className="cms:flex cms:flex-1 cms:items-center cms:gap-3 cms:text-sm/6 cms:text-muted-fg">
						<span className="cms:flex cms:items-center cms:justify-center cms:rounded-md cms:bg-muted cms:block-16 cms:inline-16">
							<ImageIcon aria-hidden={true} className="cms:block-5 cms:inline-5" />
						</span>
						{value !== "" ? `Missing media "${value}"` : "No image selected."}
					</span>
				)}
				<Modal isOpen={isOpen} onOpenChange={setOpen}>
					<Button intent="outline" size="sm">
						{selected != null ? "Change" : "Choose"}
					</Button>
					<ModalContent size="3xl">
						<ModalHeader>
							<ModalTitle>Choose {label.toLowerCase()}</ModalTitle>
						</ModalHeader>
						<ModalBody className="cms:gap-4">
							<MediaUploader
								allowsMultiple={false}
								onlyImages={true}
								onUploaded={(option) => {
									setUploaded((current) => [option, ...current]);
									onChange(option.id);
									setOpen(false);
								}}
							/>
							<SearchField aria-label="Search the media library" value={query} onChange={setQuery}>
								<SearchInput placeholder="Search the media library…" />
							</SearchField>
							<ListBox
								aria-label="Media library"
								layout="grid"
								items={visible}
								selectionMode="single"
								selectedKeys={value !== "" ? [value] : []}
								onSelectionChange={(keys) => {
									const [key] = keys === "all" ? [] : [...keys];

									if (key != null) {
										onChange(String(key));
										setOpen(false);
									}
								}}
								renderEmptyState={() => <Text className="cms:col-span-full">No images found.</Text>}
								className="cms:grid cms:grid-cols-2 cms:gap-3 cms:overflow-auto cms:p-0.5 cms:outline-0 cms:max-block-96 cms:sm:grid-cols-4"
							>
								{(option) => (
									<ListBoxItem id={option.id} textValue={option.label} className={optionStyles}>
										<Thumbnail option={option} />
										<span className="cms:truncate cms:text-center cms:inline-full">
											{option.label}
										</span>
									</ListBoxItem>
								)}
							</ListBox>
						</ModalBody>
						<ModalFooter>
							<ModalClose>Close</ModalClose>
						</ModalFooter>
					</ModalContent>
				</Modal>
				{isOptional === true && value !== "" && (
					<Button
						intent="plain"
						size="sm"
						onPress={() => {
							onChange("");
						}}
					>
						Remove
					</Button>
				)}
			</div>
			{errors.length > 0 && (
				<Text className="cms:mbs-1 cms:text-danger-subtle-fg">{errors.join(" ")}</Text>
			)}
		</div>
	);
}
