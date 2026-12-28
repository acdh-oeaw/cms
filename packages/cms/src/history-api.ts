import { createErrorResponse } from "./api-errors.ts";
import type { Cms } from "./cms.ts";
import { toErrorResponse } from "./entry-api.ts";
import type { RequestContext } from "./request.ts";
import { RevisionNotFoundError, resolvePublished } from "./storage/types.ts";
import { getVersionSummary } from "./summaries.ts";
import { type EntryTarget, resolveTarget } from "./target.ts";

type HistoryHandler = (
	context: RequestContext,
	params: { target: EntryTarget; revision: string },
) => Promise<Response>;

/** Handlers for the published versions of an entry. Restoring one needs none: it is saved like any other change. */
export function createHistoryHandlers(cms: Cms): { list: HistoryHandler; read: HistoryHandler } {
	const { config, storage } = cms;

	const createNotFoundResponse = (): Response =>
		createErrorResponse({ code: "not-found" }, { status: 404 });

	return {
		async list({ url }, { target }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return toErrorResponse(resolved.error);
			}

			const page = Number(url.searchParams.get("page") ?? "1");

			if (!Number.isInteger(page) || page < 1 || page > 10_000) {
				return createErrorResponse({ code: "invalid-request" }, { status: 400 });
			}

			if (storage.listVersions == null) {
				return createNotFoundResponse();
			}

			const { versions, hasMore } = await storage.listVersions({
				revision: await resolvePublished(storage),
				path: resolved.value.path,
				page,
			});

			return Response.json({ versions: versions.map((item) => getVersionSummary(item)), hasMore });
		},

		async read(_context, { target, revision }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return toErrorResponse(resolved.error);
			}

			if (storage.listVersions == null) {
				return createNotFoundResponse();
			}

			try {
				/** Without `data` if the entry was deleted with this version. */
				return Response.json({ data: await storage.read(revision, resolved.value.path) });
			} catch (error) {
				if (RevisionNotFoundError.is(error)) {
					return createNotFoundResponse();
				}

				throw error;
			}
		},
	};
}
