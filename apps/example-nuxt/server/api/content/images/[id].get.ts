import { defineEventHandler, getRouterParam } from "nuxt/server";

import { getContent } from "../../../cms/content.ts";
import { cms } from "../../../cms/server.ts";

const widths = [320, 640, 960, 1280, 1920];

/** The attributes of an image in the media library, or `null` if it does not exist, or is another type of file. */
export default defineEventHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true })!;
	const entry = await (await getContent(event)).entry("media", id);

	if (entry == null || !entry.data.contentType.startsWith("image/")) {
		return null;
	}

	const { data } = entry;

	return {
		src: cms.getImageUrl(id, data, { width: 960 }),
		srcset: cms.getImageSrcSet(id, data, widths),
		alt: data.alt ?? "",
		width: data.width,
		height: data.height,
	};
});
