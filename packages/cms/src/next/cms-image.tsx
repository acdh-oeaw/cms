import type { ReactNode } from "react";

import type { Cms } from "../cms.ts";
import { mediaCollectionName } from "../shared/media-collection.ts";
import { getImageData } from "../media/entry.ts";
import type { Reader } from "../reader.ts";
import type { Config } from "../schema/config.ts";

export interface CmsImageProps {
	/** The id of a media entry. */
	id: string;
	/** Overrides the media entry's alternative text. */
	alt?: string;
	/** The locale of the alternative text. Required if the media collection is `translated`, unless there is an `alt`. */
	locale?: string;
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
	cms: Pick<Cms<TConfig>, "config" | "getImageSrcSet" | "getImageUrl">,
	getContent: () => Promise<Reader<TConfig>>,
): (props: CmsImageProps) => Promise<ReactNode> {
	return async function CmsImage(props) {
		const {
			id,
			alt,
			locale,
			sizes = "100vw",
			widths = [320, 640, 960, 1280, 1920],
			loading = "lazy",
			fetchPriority,
			className,
		} = props;

		const content = await getContent();
		const entry = await content.entry(mediaCollectionName as never, id);
		const data = getImageData(cms.config, entry?.data, { alt, locale });

		if (data == null || !data.contentType.startsWith("image/")) {
			return null;
		}

		return (
			<img
				src={cms.getImageUrl(id, data, { width: 960 })}
				srcSet={cms.getImageSrcSet(id, data, widths)}
				sizes={sizes}
				alt={data.alt}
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
