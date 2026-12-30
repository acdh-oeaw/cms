/**
 * Nuxt adds the global styles of the site, i.e. the option `css`, to all pages. They must not apply to the admin ui, which
 * has styles of its own.
 */

/** Only what is used here of the manifest of the build. */
export type Manifest = Record<string, { css?: Array<string>; isEntry?: boolean }>;

/** The files with the global styles. Those of single components, and pages, are in other files. */
export function getSiteStyles(manifest: Manifest): Array<string> {
	return Object.values(manifest).flatMap(({ css = [], isEntry }) => (isEntry === true ? css : []));
}

const stylesheets = /<link\b(?=[^>]*\brel="?stylesheet\b)[^>]*>/g;

/**
 * Disables the global styles in the head of pages of the admin ui, which mark their own styles with `data-acdh-cms`. The
 * elements are kept, since vite would add them again otherwise, with modules which are loaded later.
 *
 * In development, there are no `files`: only the styles of components are kept then.
 */
export function disableSiteStyles(
	head: ReadonlyArray<string>,
	files: ReadonlyArray<string> | undefined,
): Array<string> {
	if (!head.some((chunk) => chunk.includes("data-acdh-cms="))) {
		return [...head];
	}

	return head.map((chunk) =>
		chunk.replaceAll(stylesheets, (link) => {
			const isSiteStyle =
				files != null ? files.some((file) => link.includes(file)) : !link.includes("type=style");

			return isSiteStyle ? link.replace("<link", '<link media="not all"') : link;
		}),
	);
}
