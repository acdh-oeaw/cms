import { RateLimitError } from "./storage/types.ts";

/** Responds with a 503 when the content storage is rate limiting, so that the editor can say when to try again. */
export async function handleRateLimits<T>(
	handler: () => Promise<T>,
	now: () => number = Date.now,
): Promise<Response | T> {
	try {
		return await handler();
	} catch (error) {
		if (!RateLimitError.is(error)) {
			throw error;
		}

		const retryAfter = Math.max(1, Math.ceil((error.retryAt.getTime() - now()) / 1000));

		return Response.json(
			{
				message: "The content storage is limiting requests right now.",
				retryAt: error.retryAt.toISOString(),
			},
			{ status: 503, headers: { "retry-after": String(retryAfter) } },
		);
	}
}
