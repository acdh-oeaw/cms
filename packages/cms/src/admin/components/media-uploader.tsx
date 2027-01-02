import { CircleAlert, CircleCheck, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

import type { Option } from "../../editor/options.ts";
import { fileTypes, imageTypes } from "../../editor/media-uploads.ts";
import { useMediaUploads } from "../../react/use-media-uploads.ts";
import { getFileTypesMessage, getUploadMessage } from "../shared/messages.ts";
import { Button, buttonStyles } from "./ui/button.tsx";
import { DropZone } from "./ui/drop-zone.tsx";
import { FileTrigger } from "./ui/file-trigger.tsx";
import { Link } from "./ui/link.tsx";
import { Loader } from "./ui/loader.tsx";
import { Text } from "./ui/text.tsx";

export function MediaUploader(props: {
	/** Called for each uploaded file. Without it, the page reloads once all uploads are done. */
	onUploaded?: (option: Option) => void;
	allowsMultiple?: boolean;
	onlyImages?: boolean;
}): ReactNode {
	const { onUploaded, allowsMultiple = true, onlyImages = false } = props;
	const { uploads, isUploading, upload, acceptExisting, uploadAnyway } = useMediaUploads({
		onUploaded,
		onlyImages,
	});

	/** Hydrated on its own in the media library, so it cannot rely on a provider around it. */
	return (
		<I18nProvider locale="en-GB">
			<div className="cms:flex cms:flex-col cms:gap-3">
				<DropZone
					onDrop={(event) => {
						void Promise.all(
							event.items.filter((item) => item.kind === "file").map((item) => item.getFile()),
						).then((files) => upload(allowsMultiple ? files : files.slice(0, 1)));
					}}
					className="cms:flex-col cms:gap-3 cms:bg-muted/50 cms:text-center"
				>
					<span className="cms:flex cms:items-center cms:justify-center cms:rounded-full cms:bg-bg cms:text-muted-fg cms:shadow-xs cms:ring cms:ring-border cms:block-10 cms:inline-10">
						<Upload aria-hidden={true} className="cms:block-5 cms:inline-5" />
					</span>
					<Text>Drop files here, or</Text>
					<FileTrigger
						acceptedFileTypes={onlyImages ? imageTypes : fileTypes}
						allowsMultiple={allowsMultiple}
						isPending={isUploading}
						isDisabled={isUploading}
						onSelect={(files) => {
							void upload(files != null ? [...files] : []);
						}}
						size="sm"
					>
						{allowsMultiple ? "Choose files" : "Choose a file"}
					</FileTrigger>
					<Text className="cms:text-xs/5">{getFileTypesMessage(onlyImages)}</Text>
				</DropZone>
				{uploads.length > 0 && (
					<ul aria-live="polite" className="cms:flex cms:flex-col cms:gap-1 cms:text-sm/6">
						{uploads.map((item, index) => (
							<li
								key={index}
								className={`cms:flex cms:items-center cms:gap-2 ${item.status === "error" ? "cms:text-danger-subtle-fg" : "cms:text-fg"}`}
							>
								{item.status === "uploading" ? (
									<Loader
										aria-label="Uploading"
										className="cms:text-muted-fg cms:block-4 cms:inline-4"
									/>
								) : item.status === "done" ? (
									<CircleCheck
										aria-hidden={true}
										className="cms:text-success-subtle-fg cms:block-4 cms:inline-4"
									/>
								) : (
									<CircleAlert aria-hidden={true} className="cms:block-4 cms:inline-4" />
								)}
								<span
									className={`cms:min-inline-0 ${item.status === "duplicate" ? "cms:wrap-anywhere" : "cms:truncate"}`}
								>
									{getUploadMessage(item)}
								</span>
								{item.status === "duplicate" && (
									<span className="cms:ms-auto cms:flex cms:shrink-0 cms:gap-2">
										{onUploaded != null ? (
											<Button
												intent="outline"
												size="xs"
												isDisabled={isUploading}
												onPress={() => {
													acceptExisting(index);
												}}
											>
												Use existing
											</Button>
										) : (
											<Link
												href={`/admin/media/${item.existing.id}`}
												className={buttonStyles({ intent: "outline", size: "xs" })}
											>
												Show existing
											</Link>
										)}
										<Button
											intent="plain"
											size="xs"
											isDisabled={isUploading}
											onPress={() => {
												void uploadAnyway(index);
											}}
										>
											Upload anyway
										</Button>
									</span>
								)}
							</li>
						))}
					</ul>
				)}
			</div>
		</I18nProvider>
	);
}
