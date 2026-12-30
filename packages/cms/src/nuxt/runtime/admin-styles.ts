interface HtmlContext {
	head: Array<string>;
}

/** Only what is used here, since nitro is a dependency of nuxt, whose types do not resolve from this package. */
interface NitroApp {
	hooks: {
		hook: (name: "render:html", callback: (html: HtmlContext) => void) => unknown;
	};
}

const stylesheets =
	/<style\b[^>]*>[\s\S]*?<\/style>|<link\b(?=[^>]*\brel="?(?:stylesheet|preload)\b)[^>]*>/g;

/** Set by the pages of the admin ui, on their own styles. */
export const styleAttribute = "data-acdh-cms";

/** Removes all other styles from the head of pages of the admin ui. */
export function removeSiteStyles(html: HtmlContext): void {
	if (!html.head.some((chunk) => chunk.includes(`${styleAttribute}=`))) {
		return;
	}

	html.head = html.head.map((chunk) =>
		chunk.replaceAll(stylesheets, (element: string) => {
			const isStyle = element.startsWith("<style")
				? !element.slice(0, element.indexOf(">")).includes(styleAttribute)
				: /\brel="?stylesheet\b|\bas="?style\b/.test(element);

			return isStyle ? "" : element;
		}),
	);
}

/**
 * Nuxt adds the global styles of the site, i.e. the option `css`, to all pages. They must not apply to the admin ui, which
 * has styles of its own.
 */
export default function adminStylesPlugin(nitro: NitroApp): void {
	nitro.hooks.hook("render:html", removeSiteStyles);
}
