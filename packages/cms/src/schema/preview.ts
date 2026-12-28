import type { Config } from "./config.ts";

type PreviewConfig = Pick<Config, "previewPath">;

/** The url of a page with drafts, by its public url, see `previewPath`. */
export function getPreviewUrl(config: PreviewConfig, siteUrl: string): string {
	const { previewPath } = config;

	/** Pages on another site cannot be below the path. */
	const url =
		previewPath != null && siteUrl.startsWith("/") && !siteUrl.startsWith("//")
			? `${previewPath}${siteUrl.replace(/^\/(?=$|\?)/, "")}`
			: siteUrl;

	return `${url}${url.includes("?") ? "&" : "?"}preview`;
}

/** The reverse: the path of the public page, for the path of a preview. */
export function getPublicPath(config: PreviewConfig, pathname: string): string {
	const { previewPath } = config;

	if (
		previewPath == null ||
		(pathname !== previewPath && !pathname.startsWith(`${previewPath}/`))
	) {
		return pathname;
	}

	/** Without repeated slashes, which would lead to another site. */
	return pathname.slice(previewPath.length).replace(/^\/*/, "/");
}
