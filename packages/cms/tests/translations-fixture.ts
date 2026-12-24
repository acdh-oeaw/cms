import * as v from "valibot";

import { createAllowlistAuthorizer } from "../src/auth/authorizers.ts";
import { createDevelopmentAuthProvider } from "../src/auth/providers/development.ts";
import { type Cms, createCms } from "../src/cms.ts";
import {
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	optional,
	singleton,
} from "../src/schema/public.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		media: createMediaCollection({ translated: true }),
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			fields: { name: fields.text({ label: "Name" }) },
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "title", direction: "asc" },
			fields: {
				date: fields.date({ label: "Date" }),
				image: optional(fields.image({ label: "Image" })),
			},
			translatedFields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				content: fields.textarea({ label: "Content" }),
				cover: optional(fields.image({ label: "Cover" })),
			},
			preview: ({ id, locale }) => `/${locale}/news/${id}`,
		}),
	},
	singletons: {
		home: singleton({
			label: "Home",
			path: "content/home",
			fields: {},
			translatedFields: { title: fields.text({ label: "Title" }) },
			preview: ({ locale }) => `/${locale}`,
		}),
	},
});

const content = {
	"content/people/jane": { name: "Jane" },
	"content/news/both": {
		date: "2026-01-01",
		image: "photo",
		translations: {
			en: { title: "Cherry", content: "Content" },
			de: { title: "Zebra", content: "Inhalt" },
		},
	},
	"content/news/english": {
		date: "2026-02-01",
		translations: { en: { title: "Banana", content: "" } },
	},
	"content/news/umlaut": {
		date: "2026-03-01",
		translations: {
			en: { title: "Apple", content: "" },
			de: { title: "Äpfel", content: "" },
		},
	},
	"content/home": { translations: { en: { title: "Welcome" } } },
};

/** A site in two languages, by default with some content which is only translated to one. */
export function getCmsFixture(files: Readonly<Record<string, unknown>> = content): {
	cms: Cms<typeof config>;
} {
	const cms = createCms({
		config,
		baseUrl: "https://example.org",
		storage: createMemoryStorage(files),
		auth: {
			provider: { ...createDevelopmentAuthProvider(), developmentOnly: false },
			authorizer: createAllowlistAuthorizer({ editors: ["developer"] }),
			secret: "s".repeat(32),
		},
	});

	return { cms };
}
