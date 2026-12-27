const safeHrefPattern = /^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;

/** Relative urls, fragments, and the `http(s)`, `mailto`, and `tel` schemes - notably not `javascript:`. */
export function isSafeHref(href: string): boolean {
	return safeHrefPattern.test(href.trim());
}
