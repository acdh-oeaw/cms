const instances = Symbol.for("acdh-cms.instances");

/**
 * Shares an instance between all parts of the app. Next.js bundles pages, route handlers, and the proxy separately, so
 * each gets its own copy of a module, although they run in the same process. The cms must be shared: after publishing in a
 * route handler, a page would otherwise read a cached, outdated revision, and be cached with it.
 *
 * Not in `next dev`, where changes to the app's cms modules should apply without a restart.
 */
export function createSingleton<T>(name: string, create: () => T): T {
	if (typeof __ACDH_CMS_DEV__ !== "undefined" && __ACDH_CMS_DEV__) {
		return create();
	}

	const scope = globalThis as { [instances]?: Map<string, unknown> };
	const map = (scope[instances] ??= new Map());

	if (!map.has(name)) {
		map.set(name, create());
	}

	return map.get(name) as T;
}
