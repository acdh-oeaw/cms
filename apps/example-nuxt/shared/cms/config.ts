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

export const callout = block({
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
export const button = block({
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

/** The site is in English only, but editors can translate events already. */
const locales = { en: { label: "English" }, de: { label: "Deutsch" } };

export const config = defineConfig({
	locales,
	collections: {
		media: createMediaCollection(),
		events: collection({
			label: "Events",
			path: "content/events",
			slug: { from: "title" },
			sort: { field: "date", direction: "asc" },
			fields: {
				date: fields.date({ label: "Date" }),
				format: optional(
					fields.select({
						label: "Format",
						options: [
							{ value: "on-site", label: "On site" },
							{ value: "online", label: "Online" },
						],
						defaultValue: "on-site",
					}),
				),
				audience: optional(
					fields.multiSelect({
						label: "Audience",
						options: [
							{ value: "researchers", label: "Researchers" },
							{ value: "public", label: "General public" },
						],
					}),
				),
				host: optional(fields.reference({ label: "Host", collection: "people" })),
				seats: optional(fields.number({ label: "Seats", integer: true })),
				registration: fields.object({
					label: "Registration",
					fields: {
						url: optional(fields.url({ label: "Url" })),
						deadline: optional(fields.datetime({ label: "Deadline" })),
					},
				}),
				links: fields.array(link, { label: "Links" }),
				programme: fields.blocks({
					label: "Programme",
					blocks: {
						talk: block({
							label: "Talk",
							fields: {
								speakers: fields.array(
									fields.reference({ label: "Speaker", collection: "people" }),
									{ label: "Speakers" },
								),
							},
							translatedFields: {
								title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
							},
						}),
						break: block({
							label: "Break",
							fields: { minutes: fields.number({ label: "Minutes", integer: true }) },
						}),
					},
				}),
				isCancelled: optional(fields.boolean({ label: "Cancelled" })),
			},
			translatedFields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				description: optional(
					fields.richText({ label: "Description", marks: ["bold", "italic", "link"] }),
				),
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
			contentField: "content",
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				summary: fields.textarea({
					label: "Summary",
					validation: [v.minLength(1), v.maxLength(300)],
				}),
				publicationDate: fields.date({ label: "Publication date", defaultValue: "today" }),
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
