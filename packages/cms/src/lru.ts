/**
 * Least-recently-used cache for promises, so that concurrent reads of the same key share one request. Rejected promises
 * are evicted, so that a failed request is retried on the next read.
 */
export function createPromiseCache<TValue>(params: { max: number }): {
	get: (key: string, load: () => Promise<TValue>) => Promise<TValue>;
	/** Also if it is still loading. */
	has: (key: string) => boolean;
} {
	const { max } = params;

	const entries = new Map<string, Promise<TValue>>();

	return {
		has: (key) => entries.has(key),

		get(key, load) {
			const cached = entries.get(key);

			if (cached != null) {
				/** Re-inserting moves the key to the end of the map's insertion order, i.e. marks it as most recently used. */
				entries.delete(key);
				entries.set(key, cached);

				return cached;
			}

			const promise = load();

			promise.catch(() => {
				if (entries.get(key) === promise) {
					entries.delete(key);
				}
			});

			entries.set(key, promise);

			if (entries.size > max) {
				entries.delete(entries.keys().next().value!);
			}

			return promise;
		},
	};
}

/**
 * Like `createPromiseCache()`, for large values, e.g. files: bounded by their size, rather than their number. Missing
 * values, i.e. `undefined`, are not cached, and neither are ones which are larger than the whole cache.
 */
export function createSizedPromiseCache<TValue>(params: {
	/** Of all values, in the unit of `getSize`, e.g. bytes. */
	maxSize: number;
	getSize: (value: TValue) => number;
}): {
	get: (key: string, load: () => Promise<TValue | undefined>) => Promise<TValue | undefined>;
} {
	const { maxSize, getSize } = params;

	const entries = new Map<string, TValue>();
	const pending = new Map<string, Promise<TValue | undefined>>();
	let size = 0;

	function remember(key: string, value: TValue): void {
		if (getSize(value) > maxSize) {
			return;
		}

		entries.set(key, value);
		size += getSize(value);

		for (const [oldestKey, oldest] of entries) {
			if (size <= maxSize) {
				break;
			}

			entries.delete(oldestKey);
			size -= getSize(oldest);
		}
	}

	return {
		get(key, load) {
			const cached = entries.get(key);

			if (cached !== undefined) {
				/** Marks it as most recently used, see above. */
				entries.delete(key);
				entries.set(key, cached);

				return Promise.resolve(cached);
			}

			const loading = pending.get(key);

			if (loading != null) {
				return loading;
			}

			const promise = load()
				.then((value) => {
					if (value !== undefined) {
						remember(key, value);
					}

					return value;
				})
				.finally(() => {
					pending.delete(key);
				});

			pending.set(key, promise);

			return promise;
		},
	};
}
