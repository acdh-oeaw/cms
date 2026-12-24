import { timingSafeEqual } from "node:crypto";

import * as v from "valibot";

import { cacheTags, getInvalidationTags, invalidateWithRepeat } from "../cache.ts";
import type { Logger } from "../logger.ts";
import type { Config } from "../schema/config.ts";
import type { GitHubStorage } from "../storage/github/storage.ts";
import { publishedRef } from "../storage/types.ts";
import type { ContentWebhook } from "./types.ts";

/** @see {@link https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries} */
export async function verifySignature(params: {
	secret: string;
	body: string;
	signature: string | null;
}): Promise<boolean> {
	const { secret, body, signature } = params;

	if (signature?.startsWith("sha256=") !== true) {
		return false;
	}

	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const expected = Buffer.from(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
	const actual = Buffer.from(signature.slice("sha256=".length), "hex");

	return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const zeroSha = /^0+$/;

const PushEventSchema = v.object({
	ref: v.string(),
	before: v.string(),
	after: v.string(),
});

export type PushEvent = v.InferOutput<typeof PushEventSchema>;

export function parsePushEvent(payload: unknown): PushEvent | undefined {
	const result = v.safeParse(PushEventSchema, payload);

	return result.success ? result.output : undefined;
}

/**
 * Handles a push to the published ref: records the new revision, then invalidates the pages which read changed content.
 * Changes are determined by comparing the trees of both revisions - unlike the file lists in the push payload, that is
 * also correct for force pushes, and for pushes with more commits than the payload includes.
 *
 * Invalidates a second time after `repeatAfter` milliseconds, see `invalidateWithRepeat()`.
 *
 * Returns the invalidated tags, or `undefined` if the push was not to the published ref.
 */
export async function handlePushEvent(params: {
	config: Config;
	storage: GitHubStorage;
	event: PushEvent;
	invalidate: (tags: Array<string>) => Promise<void>;
	repeatAfter?: number;
	logger?: Logger;
}): Promise<Array<string> | undefined> {
	const { config, storage, event, invalidate, repeatAfter = 10_000, logger = console } = params;

	if (event.ref !== `refs/heads/${publishedRef}` || zeroSha.test(event.after)) {
		return undefined;
	}

	let tags: Array<string>;

	if (zeroSha.test(event.before)) {
		tags = [cacheTags.all];
	} else {
		try {
			tags = getInvalidationTags(config, await storage.diff(event.before, event.after));
		} catch (error) {
			logger.warn(
				"Comparing the pushed revisions failed, so all cached pages are invalidated.",
				error,
			);
			tags = [cacheTags.all];
		}
	}

	storage.setRevision(publishedRef, event.after);

	await invalidateWithRepeat({ invalidate, tags, repeatAfter, logger });

	return tags;
}

/**
 * Only `ref`, `before` and `after` are read, but the cap must admit github's push payloads, whose `commits` list the
 * changed files of each commit - a rejected push leaves pages stale until their `maxAge`.
 */
const maxBodySize = 5 * 1024 * 1024;

/**
 * Receives github push events - configure the repository webhook with content type `application/json`, and the same
 * secret - and invalidates the cached pages which read changed content.
 */
export function createGitHubWebhook(params: {
	storage: GitHubStorage;
	secret: string;
}): ContentWebhook {
	const { storage, secret } = params;

	if (secret === "") {
		throw new Error("The github webhook requires a secret.");
	}

	return {
		async handle({ request, config, invalidate, onChange, logger }) {
			const length = Number(request.headers.get("content-length") ?? Number.NaN);

			/** Checked before reading the body, which would otherwise be buffered in full before its signature is verified. */
			if (!Number.isInteger(length) || length > maxBodySize) {
				return new Response(null, { status: 413 });
			}

			const body = await request.text();
			const signature = request.headers.get("x-hub-signature-256");

			if (!(await verifySignature({ secret, body, signature }))) {
				return new Response("Invalid signature.", { status: 401 });
			}

			/** Includes `ping`, which github sends when the webhook is created. */
			if (request.headers.get("x-github-event") !== "push") {
				return new Response(null, { status: 204 });
			}

			const event = parsePushEvent(JSON.parse(body));

			if (event == null) {
				return new Response("Invalid push event.", { status: 400 });
			}

			const tags = await handlePushEvent({ config, storage, event, invalidate, logger });

			onChange();

			return Response.json({ invalidated: tags ?? [] });
		},
	};
}
