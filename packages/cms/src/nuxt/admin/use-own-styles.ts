import { onScopeDispose } from "vue";

const siteStyles = "link[rel=stylesheet], style[data-vite-dev-id]";

/**
 * The server removes the styles of the site from pages of the admin ui, see `runtime/admin-styles.ts`. But vite adds them
 * again in the browser: in development, and with modules which are loaded later.
 */
export function useOwnStyles(): void {
	if (typeof document === "undefined") {
		return;
	}

	function disable(): void {
		for (const element of document.head.querySelectorAll(siteStyles)) {
			/** Not removed, since vite waits until they are loaded. */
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
