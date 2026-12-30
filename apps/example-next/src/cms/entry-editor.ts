"use client";

import { createEntryEditor } from "@acdh-oeaw/cms/next/entry-editor";

import { config } from "./config.ts";
import { ImageHotspotsEditor } from "./image-hotspots-editor.tsx";

export const EntryEditor = createEntryEditor(config, {
	blockEditors: { imageHotspots: ImageHotspotsEditor },
});
