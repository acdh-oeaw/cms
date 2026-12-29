import {
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	optional,
} from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

/** Imported by both the server and the admin ui, so this module must not import server-only code. */

export const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "publicationDate", direction: "desc" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				publicationDate: fields.date({ label: "Publication date" }),
				image: optional(fields.image({ label: "Cover image" })),
				content: fields.richText({
					label: "Content",
					marks: ["bold", "italic", "link"],
					nodes: ["heading", "bulletList", "orderedList"],
					linkCollections: ["news", "media"],
				}),
			},
			preview(entry) {
				return `/news/${entry.id}`;
			},
		}),
	},
});
