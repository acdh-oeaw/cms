import type { ReferenceOption } from "./summaries.ts";
import type { EntryUsage } from "./usages.ts";
import type { ValidationIssue } from "./writer.ts";
import type { MergeConflict } from "./schema/merge.ts";

/** The body of error responses of the api. Codes instead of messages, for the admin ui to describe, in any language. */
export type ApiErrorBody =
	| { code: "already-exists" }
	/** Someone else changed the entry, which should be loaded again. */
	| { code: "entry-changed" }
	| { code: "entry-deleted" }
	/** The file to upload already is in the media library. Set `allowDuplicate` to upload it anyway. */
	| { code: "file-exists"; file: ReferenceOption }
	/** An asset has to be used nowhere to be deleted. */
	| { code: "file-in-use"; usages: ReadonlyArray<EntryUsage> }
	| { code: "file-too-large"; maxSize: number }
	/** Only editors can publish, decide on reviews, or delete published entries. */
	| { code: "forbidden" }
	| { code: "invalid-entry"; issues: ReadonlyArray<ValidationIssue> }
	| { code: "invalid-request" }
	/** Someone else changed the same fields. */
	| { code: "merge-conflict"; fields: ReadonlyArray<MergeConflict> }
	/** Someone else deleted the comment. */
	| { code: "no-comment" }
	/** Only drafts can be reviewed, or published without sending the data. */
	| { code: "no-draft" }
	/** Only drafts for which a review was requested can be approved, or sent back. */
	| { code: "no-review" }
	| { code: "not-found" }
	| { code: "not-signed-in" }
	/** Someone else changed the entry: saving a draft merges the changes, which can then be published. */
	| { code: "publish-conflict" }
	/** The content storage is limiting requests, until this iso date-time. */
	| { code: "rate-limited"; retryAt: string }
	/** Others are changing content at the same time. */
	| { code: "try-again" }
	| { code: "unsupported-file-type" }
	| { code: "upload-expired" }
	/** The file is missing, or not the one which was announced. */
	| { code: "upload-failed" };

export function createErrorResponse(
	body: ApiErrorBody,
	init: { status: number; headers?: Record<string, string> },
): Response {
	return Response.json(body, init);
}
