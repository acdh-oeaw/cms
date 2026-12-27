import type { Result } from "better-result";
import * as v from "valibot";

import type { Session } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { parseBody, toErrorResponse } from "./entry-api.ts";
import type { RequestContext } from "./request.ts";
import { maxCommentLength } from "./schema/comment-fields.ts";
import { getCommentSummary } from "./summaries.ts";
import { type EntryTarget, resolveTarget } from "./target.ts";
import type { WriteError } from "./writer.ts";

const CommentBodySchema = v.object({
	text: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(maxCommentLength)),
	field: v.optional(v.pipe(v.string(), v.nonEmpty(), v.maxLength(500))),
});

type CommentHandler = (
	context: RequestContext,
	params: { target: EntryTarget; session: Session; id: string },
) => Promise<Response>;

/** Handlers for the comments of an entry. All of them respond with its comments, including those others just added. */
export function createCommentHandlers(cms: Cms): {
	list: CommentHandler;
	add: CommentHandler;
	resolve: CommentHandler;
	reopen: CommentHandler;
	remove: CommentHandler;
} {
	const { comments } = cms;

	async function respond(
		{ target, session }: { target: EntryTarget; session: Session },
		result: Result<unknown, WriteError>,
	): Promise<Response> {
		return result.isOk()
			? Response.json({
					comments: (await comments.list(target)).map((item) => getCommentSummary(item, session)),
				})
			: toErrorResponse(result.error);
	}

	return {
		list: (_context, params) => respond(params, resolveTarget(cms.config, params.target)),

		async add(context, params) {
			const body = await parseBody(context.request, CommentBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const { target, session } = params;

			return respond(params, await comments.add({ target, actor: session, ...body.data }));
		},

		async resolve(_context, { target, session, id }) {
			return respond({ target, session }, await comments.resolve({ target, id, actor: session }));
		},

		async reopen(_context, { target, session, id }) {
			return respond({ target, session }, await comments.reopen({ target, id, actor: session }));
		},

		async remove(_context, { target, session, id }) {
			return respond({ target, session }, await comments.remove({ target, id, actor: session }));
		},
	};
}
