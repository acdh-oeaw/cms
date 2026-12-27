import {
	block,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	hasRichTextContent,
	optional,
	singleton,
} from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

/** Imported by both the server and the admin ui, so this module must not import server-only code. */

const callout = block({
	label: "Callout",
	fields: {
		tone: fields.select({
			label: "Tone",
			options: [
				{ value: "info", label: "Information" },
				{ value: "warning", label: "Warning" },
			],
			defaultValue: "info",
		}),
		text: fields.textarea({ label: "Text", validation: [v.minLength(1)] }),
	},
});

const figure = block({
	label: "Figure",
	fields: { image: fields.image({ label: "Image" }) },
});

/** Inline, i.e. within a line of text. */
const button = block({
	label: "Button",
	fields: {
		label: fields.text({ label: "Label", validation: [v.minLength(1)] }),
		href: fields.url({
			label: "Url",
			description: "A path on this site, e.g. /about, or a full url.",
			allowRelative: true,
		}),
	},
});

/** Exported to number them in pages, see `server/content/number-footnotes.ts`. */
export const footnote = block({
	label: "Footnote",
	fields: {
		text: fields.richText({
			label: "Text",
			marks: ["italic", "link"],
			validation: [v.check(hasRichTextContent, "Must not be empty.")],
		}),
	},
});

const content = fields.richText({
	label: "Content",
	marks: ["bold", "italic", "link", "code"],
	nodes: ["heading", "bulletList", "orderedList", "blockquote", "table"],
	blocks: { callout, figure },
	linkCollections: ["pages", "news", "media"],
	inlineBlocks: { button, footnote },
});

const link = fields.object({
	label: "Link",
	fields: {
		label: fields.text({ label: "Label", validation: [v.minLength(1)] }),
		href: fields.url({
			label: "Url",
			description: "A path on this site, e.g. /about, or a full url.",
			allowRelative: true,
		}),
	},
});

const sections = {
	text: block({
		label: "Text",
		fields: { title: optional(fields.text({ label: "Title" })), content },
	}),
	links: block({ label: "Links", fields: { links: fields.array(link, { label: "Links" }) } }),
	/** Rendered with the accordion of ui sdk, see `app/components/sections.vue`. */
	accordion: block({
		label: "Accordion",
		fields: {
			items: fields.array(
				fields.object({
					label: "Item",
					fields: {
						title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
						content,
					},
				}),
				{ label: "Items" },
			),
		},
	}),
};

/** Routes of the app, which take precedence over pages with the same id. */
const reservedPageIds = new Set(["admin", "api", "events", "media", "news", "search"]);

export const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		events: collection({
			label: "Events",
			path: "content/events",
			slug: { from: "title" },
			sort: { field: "date", direction: "asc" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				date: fields.date({ label: "Date" }),
			},
			preview() {
				return "/events";
			},
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "publicationDate", direction: "desc" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				summary: fields.textarea({
					label: "Summary",
					validation: [v.minLength(1), v.maxLength(300)],
				}),
				publicationDate: fields.date({ label: "Publication date" }),
				image: optional(fields.image({ label: "Cover image" })),
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
				content,
			},
			preview(entry) {
				return `/news/${entry.id}`;
			},
		}),
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			id: {
				validation: [
					v.check((id) => !reservedPageIds.has(id), "This id is used by a route of the app."),
				],
			},
			sort: { field: "title", direction: "asc" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				sections: fields.blocks({ label: "Sections", blocks: sections }),
			},
			preview(entry) {
				return `/${entry.id}`;
			},
		}),
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			sort: { field: "name", direction: "asc" },
			fields: {
				name: fields.text({ label: "Name", validation: [v.minLength(1)] }),
				website: optional(fields.url({ label: "Website" })),
			},
		}),
	},
	singletons: {
		home: singleton({
			label: "Home",
			path: "content/home",
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				lead: fields.textarea({ label: "Lead" }),
				sections: fields.blocks({ label: "Sections", blocks: sections }),
			},
			preview() {
				return "/";
			},
		}),
	},
});
