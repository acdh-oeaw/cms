"use client";

import { createEntryEditor } from "@acdh-oeaw/cms/next/entry-editor";

import { config } from "./config.ts";
import { ButtonPreview } from "./button-preview.tsx";
import { ImageHotspotsEditor, ImageHotspotsPreview } from "./image-hotspots-editor.tsx";

export const EntryEditor = createEntryEditor(config, {
	blockEditors: {
		button: { preview: ButtonPreview },
		imageHotspots: { form: ImageHotspotsEditor, preview: ImageHotspotsPreview },
	},
});
