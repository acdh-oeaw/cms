import type { ReactNode } from "react";

import type { Cms } from "../cms.ts";
import { type MediaEntryData, mediaCollectionName } from "../media/collection.ts";
import type { Reader } from "../reader.ts";
import type { Config } from "../schema/config.ts";

export interface CmsImageProps {
	/** The id of a media entry. */
	id: string;
	/** Overrides the media entry's alternative text. */
	alt?: string;
	/** Matches the image's rendered width at different viewport sizes, e.g. `(min-width: 48rem) 48rem, 100vw`. */
	sizes?: string;
	widths?: ReadonlyArray<number>;
	loading?: "eager" | "lazy";
	/** E.g. `high` for an image which is likely the largest contentful paint. */
	fetchPriority?: "auto" | "high" | "low";
	className?: string;
}

/** Creates the component which renders images of the media library. Use it in a component with `"use cache"`. */
export function createCmsImage<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "getImageSrcSet" | "getImageUrl">,
	getContent: () => Promise<Reader<TConfig>>,
): (props: CmsImageProps) => Promise<ReactNode> {
	return async function CmsImage(props) {
		const {
			id,
			alt,
			sizes = "100vw",
			widths = [320, 640, 960, 1280, 1920],
			loading = "lazy",
			fetchPriority,
			className,
		} = props;

		const content = await getContent();
		const entry = await content.entry(mediaCollectionName as never, id);
		const data = entry?.data as MediaEntryData | undefined;

		if (data == null || !data.contentType.startsWith("image/")) {
			return null;
		}

		return (
			<img
				src={cms.getImageUrl(id, data, { width: 960 })}
				srcSet={cms.getImageSrcSet(id, data, widths)}
				sizes={sizes}
				alt={alt ?? data.alt}
				width={data.width}
				height={data.height}
				loading={loading}
				fetchPriority={fetchPriority}
				decoding="async"
				className={className}
			/>
		);
	};
}
