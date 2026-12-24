/** Runs at most `max` tasks at a time. Others wait for their turn, in order. */
export function createLimiter(max: number): <T>(task: () => Promise<T>) => Promise<T> {
	const waiting: Array<() => void> = [];
	let running = 0;

	return async (task) => {
		if (running < max) {
			running += 1;
		} else {
			/** Takes over the place of the task which finishes. */
			await new Promise<void>((resolve) => {
				waiting.push(resolve);
			});
		}

		try {
			return await task();
		} finally {
			const next = waiting.shift();

			if (next != null) {
				next();
			} else {
				running -= 1;
			}
		}
	};
}
