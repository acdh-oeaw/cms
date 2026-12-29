import type { EntryEditorState } from "./entry-editor.ts";

/** Which of the actions for reviews to offer, see `run()` of the editor. */
export interface ReviewActions {
	/** For contributors, who cannot publish. Again after making the changes which were requested. */
	canRequest: boolean;
	canApprove: boolean;
	/** Also after a draft was approved, or changes were requested. */
	canRequestChanges: boolean;
	canWithdraw: boolean;
}

export function getReviewActions(
	editor: Pick<EntryEditorState, "canPublish" | "hasDraft" | "review">,
): ReviewActions {
	const { canPublish, hasDraft, review } = editor;
	const isReviewed = hasDraft && review != null;

	return {
		canRequest: !canPublish && (review == null || review.status === "changes-requested"),
		canApprove: isReviewed && canPublish && review.status !== "approved",
		canRequestChanges: isReviewed && canPublish,
		canWithdraw: isReviewed,
	};
}
