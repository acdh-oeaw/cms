import { TaggedError } from "better-result";

/** Too many tasks are waiting already. */
export class LimiterFullError extends TaggedError("LimiterFullError")<{
	readonly message: string;
}> {}

/**
 * Runs at most `max` tasks at a time. Others wait for their turn, in order - or are rejected with a `LimiterFullError`, if
 * `maxWaiting` already do.
 */
export function createLimiter(
	max: number,
	options: { maxWaiting?: number } = {},
): <T>(task: () => Promise<T>) => Promise<T> {
	const { maxWaiting = Number.POSITIVE_INFINITY } = options;

	const waiting: Array<() => void> = [];
	let running = 0;

	return async (task) => {
		if (running < max) {
			running += 1;
		} else if (waiting.length >= maxWaiting) {
			throw new LimiterFullError({ message: "Too many tasks are waiting." });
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
