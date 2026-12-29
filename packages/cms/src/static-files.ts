import type { Cms } from "./cms.ts";
import { variantParams } from "./media/transform.ts";

/** A file which has to be part of a build for a site without a server. */
export interface StaticFile {
	cms: Cms;
	/** What the `/media/` route would be requested with, see `serveFile()`. */
	url: string;
}

/** By the path to write them to, which is also their url on the site. */
export type StaticFiles = Map<string, StaticFile>;

/**
 * Shared via `globalThis`, since pages are bundled with a copy of this module, and the integration of the framework,
 * which writes the files, uses another one.
 */
const key = Symbol.for("@acdh-oeaw/cms/static-files");
const registry = globalThis as { [key]?: StaticFiles | undefined };

/** From now on, urls of files are paths which can be written to disk, and collected. Pass `false` to go back. */
export function collectStaticFiles(isEnabled: boolean): StaticFiles {
	const files: StaticFiles = new Map();

	registry[key] = isEnabled ? files : undefined;

	return files;
}

/** `undefined` unless files are collected. */
export function getStaticFiles(): StaticFiles | undefined {
	return registry[key];
}

/**
 * Files on disk cannot depend on query parameters, so those of variants become a directory:
 * `/media/id/photo.jpg?w=960&f=webp` is `/media/id/w-960/photo.webp`.
 */
export function getStaticPath(url: string): string {
	const [pathname = "", search = ""] = url.split("?");
	const params = new URLSearchParams(search);
	const variant = variantParams
		.filter((name) => name !== "f" && params.has(name))
		.map((name) => `${name}-${params.get(name)!}`)
		.join("-");

	if (variant === "") {
		return pathname;
	}

	const index = pathname.lastIndexOf("/");
	const name = pathname.slice(index + 1).replace(/\.[^.]*$/, "");

	return `${pathname.slice(0, index)}/${variant}/${name}.${params.get("f") ?? "webp"}`;
}
