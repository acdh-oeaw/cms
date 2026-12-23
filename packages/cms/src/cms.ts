import type { APIContext } from "astro";

import { createCachedReader } from "./astro.ts";
import { type Auth, type AuthOptions, createAuth } from "./auth/sessions.ts";
import { getInvalidationTags, invalidateWithRepeat } from "./cache.ts";
import { type Draft, type Drafts, createDrafts } from "./drafts.ts";
import type { AssetStorage } from "./media/assets.ts";
import { type MediaEntryData, isRasterImage, mediaCollectionName } from "./media/collection.ts";
import type { ImageOptions, ImageService, ImageSource } from "./media/images.ts";
import { createRepositoryAssetStorage } from "./media/repository.ts";
import { type MediaService, createMediaService } from "./media/service.ts";
import { createSharpImageService } from "./media/transform.ts";
import { type Reader, createReader } from "./reader.ts";
import type { Config } from "./schema/config.ts";
import type { SearchIndex } from "./search/index.ts";
import type { ContentStorage } from "./storage/types.ts";
import type { ContentWebhook } from "./webhooks/types.ts";

export interface AssetsOptions {
	/** All storages which hold uploaded files - including ones which only serve files uploaded before switching. */
	storages: ReadonlyArray<AssetStorage>;
	/** The name of the storage new uploads go to. Defaults to the first one. */
	uploadTo?: string;
}

export interface CmsOptions<TConfig extends Config> {
	config: TConfig;
	/** The site's public url, e.g. for image services which read originals from the site. */
	baseUrl: string;
	/** Where content is stored, e.g. `createGitHubStorage()`. */
	storage: ContentStorage;
	/** Where uploaded files are stored. Defaults to the content storage, see `createRepositoryAssetStorage()`. */
	assets?: AssetsOptions;
	/**
	 * How editors sign in, and what they may do. Pass a function to create it on first use, so that a misconfigured admin
	 * ui does not take down the public site.
	 */
	auth: AuthOptions | (() => AuthOptions);
	/** How images are resized and converted. Defaults to `createSharpImageService()`. */
	images?: ImageService;
	/** Kept up to date when content changes. Querying it is up to the site. */
	search?: SearchIndex;
	/** By name, served at `/api/webhooks/<name>`. */
	webhooks?: Readonly<Record<string, ContentWebhook>>;
	/** In bytes, 20mb by default. The server's limit for request bodies must not be lower. */
	maxUploadSize?: number;
	/**
	 * Public paths, including everything below them, whose responses are never cached, e.g. `/search` - which would
	 * otherwise be cached separately for every query.
	 */
	uncachedPaths?: ReadonlyArray<string>;
}

type MediaReference = Pick<MediaEntryData, "contentType" | "key" | "storage" | "width">;

export interface Cms<TConfig extends Config = Config> {
	readonly config: TConfig;
	readonly storage: ContentStorage;
	readonly drafts: Drafts;
	/** By name. */
	readonly assets: Readonly<Record<string, AssetStorage>>;
	readonly images: ImageService;
	readonly webhooks: Readonly<Record<string, ContentWebhook>>;
	readonly maxUploadSize: number;
	readonly uncachedPaths: ReadonlyArray<string>;
	getAuth: () => Auth;
	getMedia: () => MediaService;
	/** Reads published content, without any caching - e.g. for search indexes, or in scripts. */
	createReader: () => Reader<TConfig>;
	/**
	 * Tags the response with everything it reads. The middleware exposes one per request as `Astro.locals.content`, which
	 * pins the content revision.
	 */
	createCachedReader: (context: Pick<APIContext, "cache">) => Reader<TConfig>;
	/** Reads drafts instead of the published versions of their entries. Must never be cached. */
	createPreviewReader: (drafts: ReadonlyArray<Draft>) => Reader<TConfig>;
	/** The url of the file as uploaded, served by `/media/[id]/[file]`. */
	getMediaUrl: (id: string, data: Pick<MediaEntryData, "key">) => string;
	/** The url of a resized and converted image - or of the file as uploaded, for anything but raster images. */
	getImageUrl: (id: string, data: MediaReference, options?: ImageOptions) => string;
	/**
	 * A `srcset` for the given widths - skipping widths above the original's, which would only upscale. An original
	 * narrower than all of them gets the smallest width, which leaves it as wide as it is.
	 */
	getImageSrcSet: (
		id: string,
		data: MediaReference,
		widths: ReadonlyArray<number>,
		options?: Omit<ImageOptions, "width">,
	) => string | undefined;
	/** After content was changed elsewhere: brings the search index up to date, in the background. */
	onChange: () => void;
	/** After the files at `paths` were changed: invalidates the cached pages which read them, and calls `onChange()`. */
	invalidate: (context: Pick<APIContext, "cache">, paths: ReadonlyArray<string>) => Promise<void>;
}

/**
 * Webp unless requested otherwise: an explicit format keeps one cacheable response per url, where `Accept`-based
 * negotiation would need caches to vary on `Accept`.
 */
const defaultImageOptions: ImageOptions = { format: "webp" };

/** Puts the layers together: content storage, asset storage, auth, and image service are interchangeable. */
export function createCms<TConfig extends Config>(options: CmsOptions<TConfig>): Cms<TConfig> {
	const {
		config,
		baseUrl,
		storage,
		images = createSharpImageService(),
		search,
		webhooks = {},
		maxUploadSize = 20 * 1024 * 1024,
		uncachedPaths = [],
	} = options;

	const mediaCollection = config.collections[mediaCollectionName];

	if (mediaCollection == null) {
		throw new Error(
			`The config needs a "${mediaCollectionName}" collection, see \`createMediaCollection()\`.`,
		);
	}

	const storages = options.assets?.storages ?? [
		createRepositoryAssetStorage({
			storage,
			path: mediaCollection.path,
			commitMessage: config.commitMessage,
		}),
	];
	const assets = Object.fromEntries(storages.map((item) => [item.name, item]));
	const uploadTo = options.assets?.uploadTo ?? storages[0]?.name;

	if (Object.keys(assets).length !== storages.length) {
		throw new Error("The names of asset storages must be unique.");
	}

	if (uploadTo == null || !Object.hasOwn(assets, uploadTo)) {
		throw new Error(
			`Uploads need a configured asset storage, but there is none named "${uploadTo ?? ""}".`,
		);
	}

	const drafts = createDrafts({ config, storage });

	let auth: Auth | undefined;
	let media: MediaService | undefined;

	function getAuth(): Auth {
		auth ??= createAuth(typeof options.auth === "function" ? options.auth() : options.auth, {
			/**
			 * Set by the integration, in `astro dev` only. Not `import.meta.env.DEV`, which bun sets by itself when code does
			 * not go through vite - this must be false whenever in doubt.
			 */
			isDevelopment: typeof __ACDH_CMS_DEV__ !== "undefined" && __ACDH_CMS_DEV__,
		});

		return auth;
	}

	function getMediaUrl(id: string, data: Pick<MediaEntryData, "key">): string {
		return `/media/${id}/${data.key.slice(data.key.lastIndexOf("/") + 1)}`;
	}

	/**
	 * The original, for the image loader - or `undefined` when the image is served as uploaded: anything but raster
	 * images, since svgs scale anyway, and pdfs are not images.
	 */
	function getImageSource(id: string, data: MediaReference): ImageSource | undefined {
		const asset = assets[data.storage];

		if (asset == null || !isRasterImage(data.contentType)) {
			return undefined;
		}

		const url = getMediaUrl(id, data);

		return { url, source: asset.getSourceUrl(data.key, new URL(url, baseUrl).href) };
	}

	function onChange(): void {
		if (search == null) {
			return;
		}

		search.markStale();

		search.sync().catch((error: unknown) => {
			// oxlint-disable-next-line no-console
			console.error("Rebuilding the search index failed:", error);
		});
	}

	return {
		config,
		storage,
		drafts,
		assets,
		images,
		webhooks,
		maxUploadSize,
		uncachedPaths,
		getAuth,

		/** Created on first use, since upload tokens need the auth secret. */
		getMedia() {
			media ??= createMediaService({
				config,
				storage,
				drafts,
				collection: mediaCollectionName,
				assets,
				uploadTo,
				uploadTokens: getAuth().uploadTokens,
				maxSize: maxUploadSize,
			});

			return media;
		},

		createReader() {
			return createReader({ config, storage });
		},

		createCachedReader(context) {
			return createCachedReader({ config, storage, context });
		},

		createPreviewReader(items) {
			return createReader({
				config,
				storage,
				overlays: items.map((draft) => {
					return { path: draft.path, revision: draft.revision };
				}),
			});
		},

		getMediaUrl,

		getImageUrl(id, data, imageOptions = {}) {
			const image = getImageSource(id, data);

			return image != null
				? images.loader.getUrl(image, { ...defaultImageOptions, ...imageOptions })
				: getMediaUrl(id, data);
		},

		getImageSrcSet(id, data, widths, imageOptions = {}) {
			const image = getImageSource(id, data);

			if (image == null) {
				return undefined;
			}

			const available = widths.filter((width) => data.width == null || width <= data.width);
			const candidates =
				available.length > 0
					? available.map((width) => {
							return { width, descriptor: width };
						})
					: [{ width: Math.min(...widths), descriptor: data.width ?? Math.min(...widths) }];

			return candidates
				.map(
					({ width, descriptor }) =>
						`${images.loader.getUrl(image, { ...defaultImageOptions, ...imageOptions, width })} ${String(descriptor)}w`,
				)
				.join(", ");
		},

		onChange,

		/**
		 * Right away: with github storage, the push webhook would do so too, but only after a round trip through github -
		 * and filesystem storage has no webhook at all.
		 */
		async invalidate(context, paths) {
			onChange();

			/** Caching is disabled in development, where `invalidate()` would throw. */
			if (!context.cache.enabled) {
				return;
			}

			await invalidateWithRepeat({
				invalidate: (tags) => context.cache.invalidate({ tags }),
				tags: getInvalidationTags(config, paths),
			});
		},
	};
}
