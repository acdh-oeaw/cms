import type { Logger } from "../src/logger.ts";

/**
 * Returns the reason a promise rejects with. `expect(promise).rejects` is typed as returning `void`, so it cannot be
 * awaited without upsetting the linter - and if it is not awaited, a failed assertion goes unnoticed.
 */
export async function getRejection(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}

	throw new Error("Expected the promise to reject, but it resolved.");
}

interface LogEntry {
	level: keyof Logger;
	message: string;
	error: unknown;
}

export function createTestLogger(): { logger: Logger; logs: Array<LogEntry> } {
	const logs: Array<LogEntry> = [];

	return {
		logs,
		logger: {
			error(message, error) {
				logs.push({ level: "error", message, error });
			},
			warn(message, error) {
				logs.push({ level: "warn", message, error });
			},
		},
	};
}
