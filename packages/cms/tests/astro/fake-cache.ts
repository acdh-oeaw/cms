import type { APIContext } from "astro";

interface Options {
	maxAge?: number;
	swr?: number;
}

/**
 * Merges options like astro's own implementation, which is not exported: tags accumulate, the last `maxAge` and `swr`
 * win, and `set(false)` clears everything - but does not prevent later calls from enabling caching again.
 */
export function createCache(initial: Options = {}): APIContext["cache"] {
	let options = initial;
	let tags = new Set<string>();

	return {
		enabled: true,
		set(input: false | (Options & { tags?: Array<string> })) {
			if (input === false) {
				options = {};
				tags = new Set();

				return;
			}

			const { tags: added = [], ...rest } = input;

			options = { ...options, ...rest };
			tags = new Set([...tags, ...added]);
		},
		get tags() {
			return [...tags];
		},
		get options() {
			return { ...options, tags: [...tags] };
		},
		invalidate: () => Promise.resolve(),
	} as APIContext["cache"];
}
