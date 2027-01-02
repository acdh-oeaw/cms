import { cacheTag } from "next/cache.js";
import { draftMode } from "next/headers.js";
import { cache } from "react";

import type { Cms } from "../cms.ts";
import { type LocalizedReader, type Reader, createReaderFromSource } from "../reader.ts";
import type { CollectionName, Config, LocaleName, SingletonName } from "../schema/config.ts";
import { getSession } from "./session.ts";

/** More are ignored by next.js, per call. */
const maxTags = 128;

/** A single read of published content. Serialisable, since it is the cache key. */
export type ContentQuery =
	| { type: "entry"; name: string; id: string }
	| { type: "list"; name: string }
	| { type: "singleton"; name: string };

export interface GetContent<TConfig extends Config> {
	(options: { locale: LocaleName<TConfig> }): Promise<LocalizedReader<TConfig>>;
	(options?: { locale?: undefined }): Promise<Reader<TConfig>>;
}

/**
 * Reads published content, never drafts. Call it in a function with `"use cache"`, which is then tagged with what it
 * reads, and invalidated when that changes. Pass that function to `createGetContent()`.
 */
export async function readContent<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "createReader">,
	query: ContentQuery,
): Promise<unknown> {
	const reader = cms.createReader({
		onRead(tags) {
			for (let index = 0; index < tags.length; index += maxTags) {
				cacheTag(...tags.slice(index, index + maxTags));
			}
		},
	});

	switch (query.type) {
		case "entry": {
			return reader.entry(query.name as CollectionName<TConfig>, query.id);
		}

		case "list": {
			return reader.list(query.name as CollectionName<TConfig>);
		}

		case "singleton": {
			return reader.singleton(query.name as SingletonName<TConfig>);
		}
	}
}

/**
 * Creates the function which pages and components read content with. Published content is read with `read`, which caches
 * it, so pages can be prerendered. It has to be a function of the app, because of its `"use cache"`, see `readContent()`.
 * Each read is cached on its own, and only invalidated when its content changes, so unlike with `cms.createReader()`,
 * reads can be from different revisions while something is published.
 *
 * In draft mode, it returns drafts instead, but only to signed-in users: draft mode only says that a preview was started,
 * and not who is asking. The session is in a cookie, so in draft mode this **fails in functions with `"use cache"`**.
 *
 * With a `locale`, translated fields have plain values, see `LocalizedReader`.
 */
export function createGetContent<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "config" | "createPreviewReader" | "drafts" | "getAuth" | "getMediaUrl">,
	read: (query: ContentQuery) => Promise<unknown>,
): GetContent<TConfig> {
	const publishedReader = createReaderFromSource<TConfig>({
		config: cms.config,
		getMediaUrl: cms.getMediaUrl,
		source: {
			entry: (name, id) => read({ type: "entry", name, id }) as never,
			async entries(name, ids) {
				const entries = await Promise.all(ids.map((id) => read({ type: "entry", name, id })));

				return entries.filter((entry) => entry !== undefined) as never;
			},
			list: (name) => read({ type: "list", name }) as never,
			singleton: (name) => read({ type: "singleton", name }) as never,
		},
	});

	/** Once per request, since e.g. every image reads content. */
	const getReader = cache(async (): Promise<Reader<TConfig>> => {
		const { isEnabled } = await draftMode();

		if (!isEnabled || (await getSession(cms)) == null) {
			return publishedReader;
		}

		return cms.createPreviewReader(await cms.drafts.list());
	});

	async function getContent(
		options: {
			locale?: LocaleName<TConfig>;
		} = {},
	): Promise<LocalizedReader<TConfig> | Reader<TConfig>> {
		const reader = await getReader();

		return options.locale != null ? reader.withLocale(options.locale) : reader;
	}

	return getContent as GetContent<TConfig>;
}
