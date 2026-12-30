import { siteStyles } from "virtual:acdh-cms/site-styles";

import { disableSiteStyles } from "../site-styles.ts";

/** Only what is used here, since nitro is a dependency of nuxt, whose types do not resolve from this package. */
interface NitroApp {
	hooks: {
		hook: (name: "render:html", callback: (html: { head: Array<string> }) => void) => unknown;
	};
}

export default function adminStylesPlugin(nitro: NitroApp): void {
	nitro.hooks.hook("render:html", (html) => {
		html.head = disableSiteStyles(html.head, siteStyles);
	});
}
