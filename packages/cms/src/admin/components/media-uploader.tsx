import { CircleAlert, CircleCheck, Upload } from "lucide-react";
import { type ReactNode, useState } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

import {
	type MediaContentType,
	getUploadContentType,
	isImage,
	mediaContentTypes,
} from "../../media/content-types.ts";
import type { Option } from "./options.ts";
import { DropZone } from "./ui/drop-zone.tsx";
import { FileTrigger } from "./ui/file-trigger.tsx";
import { Loader } from "./ui/loader.tsx";
import { Text } from "./ui/text.tsx";

interface UploadState {
	name: string;
	status: "done" | "error" | "uploading";
	message?: string;
}

/** Reads the pixel size of an image in the browser - the server never decodes uploads. */
async function getDimensions(file: File): Promise<{ width: number; height: number } | undefined> {
	if (!file.type.startsWith("image/")) {
		return undefined;
	}

	const url = URL.createObjectURL(file);

	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		return image.naturalWidth > 0
			? { width: image.naturalWidth, height: image.naturalHeight }
			: undefined;
	} catch {
		return undefined;
	} finally {
		URL.revokeObjectURL(url);
	}
}

async function readMessage(response: Response, fallback: string): Promise<string> {
	const body = (await response.json().catch(() => {
		return {};
	})) as { message?: string };

	return body.message ?? fallback;
}

/** Uploads a file: announces it, `PUT`s it - to s3 directly, or through the server - and creates its media entry. */
async function upload(file: File, contentType: MediaContentType): Promise<Option> {
	const created = await fetch("/api/cms/media/uploads", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ filename: file.name, contentType, size: file.size }),
	});

	if (!created.ok) {
		throw new Error(await readMessage(created, "The upload could not be started."));
	}

	const { id, key, url, headers } = (await created.json()) as {
		id: string;
		key: string;
		url: string;
		headers: Record<string, string>;
	};

	const uploaded = await fetch(url, { method: "PUT", headers, body: file });

	if (!uploaded.ok) {
		throw new Error(await readMessage(uploaded, "The file could not be uploaded."));
	}

	const completed = await fetch("/api/cms/media", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			id,
			key,
			filename: file.name,
			contentType,
			...(await getDimensions(file)),
		}),
	});

	if (!completed.ok) {
		throw new Error(await readMessage(completed, "The upload could not be completed."));
	}

	return (await completed.json()) as Option;
}

const contentTypes = Object.keys(mediaContentTypes) as Array<MediaContentType>;
const imageTypes = contentTypes.filter((contentType) => isImage(contentType));
/** With file extensions, since the operating system may not know all types, see `getUploadContentType()`. */
const fileTypes = [
	...contentTypes,
	...contentTypes
		.filter((contentType) => !isImage(contentType))
		.map((contentType) => `.${mediaContentTypes[contentType]}`),
];

export function MediaUploader(props: {
	/** Called for each uploaded file. Without it, the page reloads once all uploads are done. */
	onUploaded?: (option: Option) => void;
	allowsMultiple?: boolean;
	onlyImages?: boolean;
}): ReactNode {
	const { onUploaded, allowsMultiple = true, onlyImages = false } = props;
	const [uploads, setUploads] = useState<Array<UploadState>>([]);

	async function uploadAll(files: Array<File>): Promise<void> {
		const accepted: Array<{ file: File; contentType: MediaContentType }> = [];
		const rejected: Array<File> = [];

		for (const file of files) {
			const contentType = getUploadContentType(file);

			if (contentType != null && (!onlyImages || isImage(contentType))) {
				accepted.push({ file, contentType });
			} else {
				rejected.push(file);
			}
		}

		setUploads([
			...accepted.map(({ file }) => {
				return { name: file.name, status: "uploading" as const };
			}),
			...rejected.map((file) => {
				return {
					name: file.name,
					status: "error" as const,
					message: "This file type is not supported.",
				};
			}),
		]);

		let failed = false;

		/** One after another, since every upload is a commit when files are stored in the repository. */
		for (const [index, { file, contentType }] of accepted.entries()) {
			try {
				// oxlint-disable-next-line no-await-in-loop
				const option = await upload(file, contentType);
				onUploaded?.(option);
				setUploads((current) =>
					current.map((item, i) => (i === index ? { ...item, status: "done" } : item)),
				);
			} catch (error) {
				failed = true;
				const message = (error as { message?: string }).message ?? "The upload failed.";
				setUploads((current) =>
					current.map((item, i) => (i === index ? { ...item, status: "error", message } : item)),
				);
			}
		}

		if (onUploaded == null && !failed && accepted.length > 0) {
			window.location.reload();
		}
	}

	const isUploading = uploads.some((item) => item.status === "uploading");

	/** Hydrated on its own in the media library, so it cannot rely on a provider around it. */
	return (
		<I18nProvider locale="en-GB">
			<div className="cms:flex cms:flex-col cms:gap-3">
				<DropZone
					onDrop={(event) => {
						void Promise.all(
							event.items.filter((item) => item.kind === "file").map((item) => item.getFile()),
						).then((files) => uploadAll(allowsMultiple ? files : files.slice(0, 1)));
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
							void uploadAll(files != null ? [...files] : []);
						}}
						size="sm"
					>
						{allowsMultiple ? "Choose files" : "Choose a file"}
					</FileTrigger>
					<Text className="cms:text-xs/5">
						{onlyImages
							? "Images (jpeg, png, webp, avif, gif, svg)."
							: "Images (jpeg, png, webp, avif, gif, svg), documents (pdf, docx, pptx, xlsx, csv, rmd), mp4, and zip."}
					</Text>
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
								<span className="cms:truncate cms:min-inline-0">
									{item.name}:{" "}
									{item.status === "uploading"
										? "uploading…"
										: item.status === "done"
											? "uploaded."
											: item.message}
								</span>
							</li>
						))}
					</ul>
				)}
			</div>
		</I18nProvider>
	);
}
