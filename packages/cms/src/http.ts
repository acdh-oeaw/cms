import { createErrorResponse } from "./api-errors.ts";
import type { Logger } from "./logger.ts";
import { RateLimitError } from "./storage/types.ts";

/** Responds with a 503 when the content storage is rate limiting, so that the editor can say when to try again. */
export async function handleRateLimits<T>(
	handler: () => Promise<T>,
	options: { logger: Logger; now?: () => number },
): Promise<Response | T> {
	const { logger, now = Date.now } = options;

	try {
		return await handler();
	} catch (error) {
		if (!RateLimitError.is(error)) {
			throw error;
		}

		logger.warn("The content storage is limiting requests.", error);

		const retryAfter = Math.max(1, Math.ceil((error.retryAt.getTime() - now()) / 1000));

		return createErrorResponse(
			{ code: "rate-limited", retryAt: error.retryAt.toISOString() },
			{ status: 503, headers: { "retry-after": String(retryAfter) } },
		);
	}
}
