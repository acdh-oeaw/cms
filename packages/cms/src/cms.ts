import { type Auth, type AuthOptions, createAuth } from "./auth/sessions.ts";
import { cacheTags, getInvalidationTags, invalidateWithRepeat } from "./cache.ts";
import { type Comments, createComments } from "./comments.ts";
import type { Deployments } from "./deployments/types.ts";
import { type Draft, type Drafts, createDrafts } from "./drafts.ts";
import { type EventHandler, withEvents } from "./events.ts";
import { type Logger, getLogger } from "./logger.ts";
import type { AssetStorage } from "./media/assets.ts";
import {
	type MediaEntryData,
	getMediaUrl as getMediaFileUrl,
	mediaCollectionName,
} from "./shared/media-collection.ts";
import { isRasterImage } from "./shared/content-types.ts";
import type { ImageOptions, ImageService, ImageSource } from "./media/images.ts";
import { createRepositoryAssetStorage } from "./media/repository.ts";
import { type MediaService, UploadTokenSchema, createMediaService } from "./media/service.ts";
import { createSharpImageService } from "./media/transform.ts";
import { type Reader, createReader } from "./reader.ts";
import type { InvalidateTags } from "./request.ts";
import type { Config } from "./schema/config.ts";
import { type SearchIndex, type SearchOptions, createSearchIndex } from "./search/index.ts";
import type { SearchQuery, SearchResults } from "./search/types.ts";
import { getStaticFiles, getStaticPath } from "./static-files.ts";
import { type ContentStorage, resolvePublished } from "./storage/types.ts";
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
	/** Site search, see `cms.search()`. The index is kept up to date when content changes. */
	search?: SearchOptions<TConfig>;
	/**
	 * Called after e.g. a review was requested, or a comment added, for notifications. Nobody waits for it, and errors are
	 * only logged. In next.js, use `after()` in it, so that it is not cut off once the response is sent.
	 */
	onEvent?: EventHandler;
	/**
	 * Lets editors see when published changes are on the site, e.g. `createGitHubStatusDeployments()`. Only for sites which
	 * have to be deployed for this.
	 */
	deployments?: Deployments;
	/** By name, served at `/api/webhooks/<name>`. */
	webhooks?: Readonly<Record<string, ContentWebhook>>;
	/** In bytes, 20mb by default. The server's limit for request bodies must not be lower. */
	maxUploadSize?: number;
	/** For problems which are not shown to anyone in detail. Defaults to the framework's, or `console`. */
	logger?: Logger;
}

type MediaReference = Pick<MediaEntryData, "contentType" | "key" | "storage" | "width">;

export interface Cms<TConfig extends Config = Config> {
	readonly config: TConfig;
	readonly baseUrl: string;
	readonly storage: ContentStorage;
	readonly drafts: Drafts;
	/** Of all entries. Not part of drafts, so they stay when these are published. */
	readonly comments: Comments;
	/** By name. */
	readonly assets: Readonly<Record<string, AssetStorage>>;
	readonly images: ImageService;
	readonly webhooks: Readonly<Record<string, ContentWebhook>>;
	readonly deployments?: Deployments;
	readonly maxUploadSize: number;
	/** Only if one was passed, see `getLogger()`. */
	readonly logger?: Logger;
	getAuth: () => Auth;
	getMedia: () => MediaService;
	/**
	 * Reads published content, from a single revision. Whatever is cached must be tagged with the tags passed to
	 * `onRead`, which are invalidated when the content changes.
	 */
	createReader: (options?: { onRead?: (tags: Array<string>) => void }) => Reader<TConfig>;
	/** Reads drafts instead of the published versions of their entries. Must never be cached. Does not check the session. */
	createPreviewReader: (drafts: ReadonlyArray<Draft>) => Reader<TConfig>;
	/** The url of the file as uploaded, served by `/media/[id]/[file]`. */
	getMediaUrl: (id: string, data: Pick<MediaEntryData, "key">) => string;
	/** The url of a resized and converted image - or of the file as uploaded, for anything but raster images. */
	getImageUrl: (id: string, data: MediaReference, options?: ImageOptions) => string;
	/**
	 * A `srcset` for the given widths - skipping widths above the original's, which would only upscale. Except for the
	 * next larger one, which leaves the original as wide as it is, so that it is also available in full size.
	 */
	getImageSrcSet: (
		id: string,
		data: MediaReference,
		widths: ReadonlyArray<number>,
		options?: Omit<ImageOptions, "width">,
	) => string | undefined;
	/** Searches published content, for a page of the site. Fails if there is no `search` option. */
	search: (query: SearchQuery) => Promise<SearchResults>;
	/** After content was changed elsewhere: brings the search index up to date, in the background. */
	onChange: () => void;
	/** After the files at `paths` were changed: invalidates what was cached from them, and calls `onChange()`. */
	invalidate: (invalidate: InvalidateTags, paths: ReadonlyArray<string>) => Promise<void>;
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
		webhooks = {},
		deployments,
		maxUploadSize = 20 * 1024 * 1024,
		logger,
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

	const { drafts, comments } = createEntryServices();

	let auth: Auth | undefined;
	let media: MediaService | undefined;

	function createEntryServices(): { drafts: Drafts; comments: Comments } {
		const { onEvent } = options;
		const drafts = createDrafts({ config, storage, logger: getLogger({ logger }) });
		const comments = createComments({ config, storage, drafts });

		return onEvent != null
			? withEvents({
					config,
					baseUrl,
					storage,
					drafts,
					comments,
					onEvent,
					logger: getLogger({ logger }),
				})
			: { drafts, comments };
	}

	function getAuth(): Auth {
		auth ??= createAuth(typeof options.auth === "function" ? options.auth() : options.auth, {
			baseUrl,
			/**
			 * Set by the adapter for the framework, in its development server only. Not `import.meta.env.DEV`, which bun sets
			 * by itself - this must be false whenever in doubt.
			 */
			isDevelopment: typeof __ACDH_CMS_DEV__ !== "undefined" && __ACDH_CMS_DEV__,
		});

		return auth;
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

		const url = getMediaFileUrl(id, data);

		return { url, source: asset.getSourceUrl(data.key, new URL(url, baseUrl).href) };
	}

	/** Without a server, the build has to write the file, see `static-files.ts`. */
	function addStaticFile(url: string): string {
		const files = getStaticFiles();

		if (files == null) {
			return url;
		}

		const path = getStaticPath(url);
		files.set(path, { cms, url });

		return path;
	}

	function getMediaUrl(id: string, data: Pick<MediaEntryData, "key">): string {
		return addStaticFile(getMediaFileUrl(id, data));
	}

	function getVariantUrl(image: ImageSource, imageOptions: ImageOptions): string {
		const url = images.loader.getUrl(image, { ...defaultImageOptions, ...imageOptions });

		if (images.transform != null) {
			return addStaticFile(url);
		}

		/** An external image service may read the original from the site. */
		if (image.source === new URL(image.url, baseUrl).href || url.includes(image.url)) {
			addStaticFile(image.url);
		}

		return url;
	}

	function logSearchError(error: unknown): void {
		getLogger({ logger }).error("Rebuilding the search index failed.", error);
	}

	function createIndex(params: SearchOptions<TConfig>): SearchIndex {
		const { backend, loadDocuments, alwaysStale } = params;

		return createSearchIndex({
			backend,
			alwaysStale,
			getRevision: () => resolvePublished(storage),
			loadDocuments: (revision) => loadDocuments(createReader({ config, storage, revision })),
			onError: logSearchError,
		});
	}

	const searchIndex = options.search != null ? createIndex(options.search) : undefined;

	function onChange(): void {
		if (searchIndex == null) {
			return;
		}

		searchIndex.markStale();
		searchIndex.sync().catch(logSearchError);
	}

	const cms: Cms<TConfig> = {
		config,
		baseUrl,
		storage,
		drafts,
		comments,
		assets,
		images,
		webhooks,
		deployments,
		maxUploadSize,
		logger,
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
				uploadTokens: getAuth().createCodec("upload", UploadTokenSchema),
				maxSize: maxUploadSize,
			});

			return media;
		},

		createReader({ onRead } = {}) {
			return createReader({
				config,
				storage,
				getMediaUrl,
				onRead:
					onRead != null
						? (tags) => {
								onRead([cacheTags.all, ...tags]);
							}
						: undefined,
			});
		},

		createPreviewReader(items) {
			return createReader({
				config,
				storage,
				getMediaUrl,
				overlays: items.map((draft) => {
					return { path: draft.path, revision: draft.revision };
				}),
			});
		},

		getMediaUrl,

		getImageUrl(id, data, imageOptions = {}) {
			const image = getImageSource(id, data);

			return image != null ? getVariantUrl(image, imageOptions) : getMediaUrl(id, data);
		},

		getImageSrcSet(id, data, widths, imageOptions = {}) {
			const image = getImageSource(id, data);

			if (image == null) {
				return undefined;
			}

			const fullWidth = data.width ?? Infinity;
			const candidates = widths
				.filter((width) => width <= fullWidth)
				.map((width) => {
					return { width, descriptor: width };
				});
			const largerWidths = widths.filter((width) => width > fullWidth);

			if (largerWidths.length > 0 && !widths.includes(fullWidth)) {
				candidates.push({ width: Math.min(...largerWidths), descriptor: fullWidth });
			}

			return candidates
				.map(
					({ width, descriptor }) =>
						`${getVariantUrl(image, { ...imageOptions, width })} ${String(descriptor)}w`,
				)
				.join(", ");
		},

		search(query) {
			if (searchIndex == null) {
				return Promise.reject(
					new Error("Search is not configured, pass a `search` option to `createCms()`."),
				);
			}

			return searchIndex.search(query);
		},

		onChange,

		/**
		 * Right away: with github storage, the push webhook would do so too, but only after a round trip through github -
		 * and filesystem storage has no webhook at all.
		 */
		async invalidate(invalidate, paths) {
			onChange();

			await invalidateWithRepeat({
				invalidate,
				tags: getInvalidationTags(config, paths),
				logger: getLogger({ logger }),
			});
		},
	};

	return cms;
}
