import { expect, test } from "bun:test";

import { getReviewActions } from "../src/editor/public.ts";

const requested = {
	status: "requested",
	requestedBy: "jo",
	requestedAt: "2026-12-01T10:00:00Z",
} as const;

test("contributors request reviews, and withdraw them", () => {
	const contributor = { canPublish: false, hasDraft: true };

	expect(getReviewActions({ ...contributor, review: undefined })).toEqual({
		canRequest: true,
		canApprove: false,
		canRequestChanges: false,
		canWithdraw: false,
	});
	expect(getReviewActions({ ...contributor, review: requested })).toEqual({
		canRequest: false,
		canApprove: false,
		canRequestChanges: false,
		canWithdraw: true,
	});
	expect(
		getReviewActions({ ...contributor, review: { ...requested, status: "changes-requested" } })
			.canRequest,
	).toBe(true);
});

test("editors decide on reviews", () => {
	const editor = { canPublish: true, hasDraft: true };

	expect(getReviewActions({ ...editor, review: undefined })).toEqual({
		canRequest: false,
		canApprove: false,
		canRequestChanges: false,
		canWithdraw: false,
	});
	expect(getReviewActions({ ...editor, review: requested })).toEqual({
		canRequest: false,
		canApprove: true,
		canRequestChanges: true,
		canWithdraw: true,
	});
	expect(getReviewActions({ ...editor, review: { ...requested, status: "approved" } })).toEqual({
		canRequest: false,
		canApprove: false,
		canRequestChanges: true,
		canWithdraw: true,
	});
});
