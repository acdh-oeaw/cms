import {
	type Fetch,
	createTypesenseIndexClient,
	createTypesenseSearchClient,
	defineCollection,
	getFacetFilter,
	indexDocuments,
} from "@acdh-oeaw/typesense-lib";
import * as v from "valibot";

import type { SearchBackend, SnippetSegment } from "./types.ts";

export type { Fetch } from "@acdh-oeaw/typesense-lib";

const definition = {
	documentSchema: v.object({
		id: v.string(),
		type: v.string(),
		locale: v.optional(v.string()),
		title: v.string(),
		text: v.string(),
		/** Stored, but not indexed. */
		url: v.string(),
	}),
	fields: {
		type: { facet: true },
		locale: { facet: true },
		title: {},
		text: {},
	},
} as const;

function truncate(text: string, maxLength = 200): string {
	if (text.length <= maxLength) {
		return text;
	}

	const end = text.lastIndexOf(" ", maxLength);

	return `${text.slice(0, end > 0 ? end : maxLength)} …`;
}

/**
 * Searches a typesense collection, behind an alias. Replacing all documents creates a new collection, and switches the
 * alias over once it is complete - so that searches never see a half-built index, and several server processes can
 * share one index, whose metadata has the revision of the content. The api key needs to manage collections and aliases; it is only used on the server.
 */
export function createTypesenseSearchBackend(params: {
	/** E.g. `https://typesense.example.org`. */
	url: string;
	apiKey: string;
	/** The alias searches go to, e.g. `my-site`. */
	collection: string;
	fetch?: Fetch;
	now?: () => number;
}): SearchBackend {
	const { url, apiKey, collection: alias, fetch, now } = params;

	const collection = defineCollection({ name: alias, ...definition });
	const indexClient = createTypesenseIndexClient({ url, apiKey, fetch });
	const searchClient = createTypesenseSearchClient({ url, apiKey, fetch });

	return {
		name: "typesense",

		async getRevision() {
			const info = await indexClient.collections.retrieve(alias);

			const revision = info?.metadata.revision;

			return typeof revision === "string" ? revision : undefined;
		},

		async replaceAll({ documents, revision }) {
			/** Earlier versions named collections differently, so that they are only deleted when asked to. */
			const previous = await indexClient.aliases.retrieve(alias);
			const hasPrevious =
				previous != null && (await indexClient.collections.retrieve(previous)) != null;

			await indexDocuments(collection, documents, {
				client: indexClient,
				allowEmpty: true,
				deletePreviousCollection: hasPrevious,
				metadata: { revision },
				now: now?.(),
			});
		},

		async search({ query, locale, types = [], page, perPage }) {
			const { hits, found, facets } = await searchClient.collection(collection).facetedSearch({
				q: query,
				queryBy: [
					{ field: "title", weight: 3 },
					{ field: "text", weight: 1 },
				],
				/** The locale can be anything, e.g. from a url. This may not throw, unlike with `f.eq()`. */
				filterBy: () =>
					getFacetFilter(collection, {
						locale: { mode: "and", selected: locale != null ? [locale] : [] },
					}),
				/** Counts per type ignore the selected types. */
				facets: { type: { mode: "or", selected: types } },
				addSelectedValues: false,
				maxFacetValues: 100,
				highlightFields: ["text"],
				highlightAffixWords: 16,
				page,
				perPage,
			});

			return {
				total: found,
				counts: Object.fromEntries(facets.type.map(({ value, count }) => [value, count])),
				hits: hits.map(({ document: { text, ...document }, highlights }) => {
					const snippet = highlights.text?.map(({ text, isMatch }): SnippetSegment => {
						return { text, highlight: isMatch };
					});

					return {
						document,
						snippet: snippet ?? [{ text: truncate(text), highlight: false }],
					};
				}),
			};
		},
	};
}
