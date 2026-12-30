import uiStyles from "@ui-sdk/core/web.css?raw";
import { useHead } from "nuxt/app";
import { styles as appStyles } from "virtual:acdh-cms/styles";

import type { Brand } from "../../admin/shared/options.ts";
import adminStyles from "../../admin/styles/admin.css?raw";
import componentStyles from "./components.css?raw";
import uiTheme from "./ui-sdk.css?raw";
import { useOwnStyles } from "./use-own-styles.ts";

/** The title, and the styles, of a page of the admin ui. Without a page, e.g. for redirects, there is no title. */
export function useAdminHead(page: { title: string; brand: Brand } | undefined): void {
	useOwnStyles();

	useHead({
		title: page != null ? `${page.title} | ${page.brand.name}` : undefined,
		titleTemplate: "%s",
		htmlAttrs: { lang: "en-GB", dir: "ltr" },
		meta: [
			{ name: "robots", content: "noindex, nofollow" },
			{ name: "color-scheme", content: "light" },
		],
		link: page?.brand.icon != null ? [{ rel: "icon", href: page.brand.icon }] : [],
		/**
		 * The styles of ui sdk are in a layer after the reset of the admin ui, and before its classes. They cannot stay in their
		 * own layer, since ui sdk adds that before all others in the browser.
		 *
		 * The styles of the site do not apply, see `site-styles.ts`.
		 */
		style: [
			"@layer properties, theme, base, admin-ui, components, utilities;",
			adminStyles,
			`@layer admin-ui { ${uiStyles} }`,
			uiTheme,
			componentStyles,
			...appStyles,
		].map((innerHTML, index) => {
			return { key: `acdh-cms-${String(index)}`, innerHTML, "data-acdh-cms": "" };
		}),
	});
}
