import {
	block,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	isSafeHref,
	optional,
	singleton,
} from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

import { type Locale, getLocalizedPath, locales } from "../i18n/routing.ts";

declare module "@acdh-oeaw/cms/schema" {
	interface Register {
		locale: Locale;
	}
}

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
		href: fields.text({
			label: "Url",
			description: "A path on this site, e.g. /en/about, or a full url.",
			validation: [v.check(isSafeHref, "Must be an http(s), mailto, tel, or relative url.")],
		}),
	},
});

const content = fields.richText({
	label: "Content",
	marks: ["bold", "italic", "link", "code"],
	nodes: ["heading", "bulletList", "orderedList", "blockquote", "table"],
	blocks: { callout, figure },
	linkCollections: ["pages", "news", "media"],
	inlineBlocks: { button },
});

const link = fields.object({
	label: "Link",
	fields: {
		label: fields.text({ label: "Label", validation: [v.minLength(1)] }),
		href: fields.text({
			label: "Url",
			description: "A path on this site, e.g. /en/about, or a full url.",
			validation: [v.check(isSafeHref, "Must be an http(s), mailto, tel, or relative url.")],
		}),
	},
});

/** The same in all languages, with translated texts. Links lead to different pages, so they are translated as a whole. */
const sections = {
	text: block({
		label: "Text",
		fields: {},
		translatedFields: { title: optional(fields.text({ label: "Title" })), content },
	}),
	links: block({
		label: "Links",
		fields: {},
		translatedFields: { links: fields.array(link, { label: "Links" }) },
	}),
};

/** Routes of the app below `/en` and `/de`, which take precedence over pages with the same id. */
const reservedPageIds = new Set(["events", "news", "search"]);

export const config = defineConfig({
	locales,
	collections: {
		media: createMediaCollection({ translated: true }),
		events: collection({
			label: "Events",
			path: "content/events",
			slug: { from: "title" },
			sort: { field: "date", direction: "asc" },
			fields: { date: fields.date({ label: "Date" }) },
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview({ locale }) {
				return getLocalizedPath(locale, "/events");
			},
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "publicationDate", direction: "desc" },
			fields: {
				publicationDate: fields.date({ label: "Publication date" }),
				image: optional(fields.image({ label: "Cover image" })),
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
			},
			translatedFields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				summary: fields.textarea({
					label: "Summary",
					validation: [v.minLength(1), v.maxLength(300)],
				}),
				content,
			},
			preview({ id, locale }) {
				return getLocalizedPath(locale, `/news/${id}`);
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
			fields: { sections: fields.blocks({ label: "Sections", blocks: sections }) },
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview({ id, locale }) {
				return getLocalizedPath(locale, `/${id}`);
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
			fields: { sections: fields.blocks({ label: "Sections", blocks: sections }) },
			translatedFields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				lead: fields.textarea({ label: "Lead" }),
			},
			preview({ locale }) {
				return getLocalizedPath(locale, "/");
			},
		}),
	},
});
