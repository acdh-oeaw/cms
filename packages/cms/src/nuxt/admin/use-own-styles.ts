import { onScopeDispose } from "vue";

/** Those of components have `type=style` in their id. */
const siteStyles = 'style[data-vite-dev-id]:not([data-vite-dev-id*="type=style"])';

/**
 * In development, vite also adds the global styles of the site in the browser, where the server cannot disable them, see
 * `site-styles.ts`.
 */
export function useOwnStyles(): void {
	if (typeof document === "undefined") {
		return;
	}

	function disable(): void {
		for (const element of document.head.querySelectorAll(siteStyles)) {
			element.setAttribute("media", "not all");
		}
	}

	disable();
	const observer = new MutationObserver(disable);
	observer.observe(document.head, { childList: true });
	onScopeDispose(() => {
		observer.disconnect();
	});
}
