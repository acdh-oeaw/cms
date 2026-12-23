import type { ImageTransformConfig, ImageTransformer } from "./transform.ts";

export interface ImageOptions {
	width?: number;
	height?: number;
	/** `fit` keeps the aspect ratio within the given size, `fill` crops to it. */
	resize?: "fill" | "fit";
	format?: "avif" | "jpg" | "png" | "webp";
	quality?: number;
}

export interface ImageSource {
	/** The original's url on the site, see `/media/[id]/[file]`. */
	url: string;
	/** Where an external image service reads the original from, see `AssetStorage.getSourceUrl()`. */
	source: string;
}

/**
 * Builds the url of a resized and converted variant of an image - like a next.js image loader. Variants are served by
 * imgproxy, see `createImgproxyLoader()`, or by the site itself, see `createTransformLoader()`.
 */
export interface ImageLoader {
	getUrl: (image: ImageSource, options: ImageOptions) => string;
}

/** How image variants are computed, see `createSharpImageService()`, and `createImgproxyImageService()`. */
export interface ImageService {
	readonly loader: ImageLoader;
	/**
	 * For services whose variants are computed by the site itself, in the `/media/` route. Without it, the route serves
	 * originals only, so that nobody can request variants which the site never links to.
	 */
	readonly transform?: {
		readonly config: ImageTransformConfig;
		readonly transformer: ImageTransformer;
	};
}
