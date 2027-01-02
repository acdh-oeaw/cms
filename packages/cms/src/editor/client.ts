import type { ApiErrorBody } from "../api-errors.ts";
import type { DeploymentStatus } from "../deployments/types.ts";
import type { MediaContentType } from "../shared/content-types.ts";
import type { CommentSummary, ReviewSummary, UsageSummary, VersionSummary } from "../summaries.ts";
import type { Option } from "./options.ts";

/** The client for the api at `/api/cms`, for the browser. Requests are authenticated with the session cookie. */

export type EditorTarget =
	| { kind: "collection"; collection: string; id?: string }
	| { kind: "singleton"; singleton: string };

/** Responses which are not from the api, e.g. of a proxy, or of s3, have an `unknown` error. */
export type ApiError = (ApiErrorBody | { code: "unknown" }) & { status: number };

/** Without a connection, functions throw instead. */
export type ApiResult<TData> = { ok: false; error: ApiError } | { ok: true; data: TData };

export interface SavedDraft {
	revision: string;
	/** If someone else changed the entry too: the state of the entry, with the changes of both. */
	merged?: { data: unknown; publishedData?: unknown; review?: ReviewSummary };
}

export interface ReviewedDraft {
	revision: string;
	review: ReviewSummary;
}

export interface PublishedEntry {
	revision: string;
	/** Whether changes to other languages remain, after publishing only one. */
	hasDraft: boolean;
	/** Of the published content, for `loadDeploymentStatus()`. `revision` is the one of the draft, if one remains. */
	publishedRevision: string;
}

export interface EntryVersionsPage {
	versions: ReadonlyArray<VersionSummary>;
	hasMore: boolean;
}

export interface EntryComments {
	comments: ReadonlyArray<CommentSummary>;
}

async function getError(response: Response): Promise<ApiError> {
	const body = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null;

	return {
		...(typeof body?.code === "string" ? (body as ApiErrorBody) : { code: "unknown" as const }),
		status: response.status,
	};
}

async function send<TData>(
	url: string,
	method: "DELETE" | "GET" | "POST" | "PUT",
	body?: unknown,
	signal?: AbortSignal,
): Promise<ApiResult<TData>> {
	const response = await fetch(url, {
		method,
		signal,
		...(body !== undefined && {
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		}),
	});

	if (response.ok) {
		return { ok: true, data: (await response.json()) as TData };
	}

	return { ok: false, error: await getError(response) };
}

/**
 * Every change needs the `revision` it is based on, to detect conflicts: the one the entry was loaded with, or the one
 * returned by the last change.
 */
export interface EntryClient {
	/** Also creates new entries: set `isNew`, so that it fails instead of changing one which already has the id. */
	saveDraft: (params: {
		data: unknown;
		revision: string;
		isNew?: boolean;
	}) => Promise<ApiResult<SavedDraft>>;
	discardDraft: (params: { revision: string }) => Promise<ApiResult<object>>;
	requestReview: (params: { revision: string }) => Promise<ApiResult<ReviewedDraft>>;
	/** Only for editors, like `requestChanges()`. A review has to be requested before. */
	approve: (params: { revision: string }) => Promise<ApiResult<ReviewedDraft>>;
	/** The `note` says what to change, and cannot be empty. */
	requestChanges: (params: { revision: string; note: string }) => Promise<ApiResult<ReviewedDraft>>;
	withdrawReview: (params: { revision: string }) => Promise<ApiResult<{ revision: string }>>;
	publish: (params: {
		/** Leave it out to publish the draft with this `revision` as it was saved, e.g. from a list of drafts. */
		data?: unknown;
		revision: string;
		/** Publishes only this language. */
		locale?: string;
		/** For new entries without a draft, see `saveDraft()`. */
		isNew?: boolean;
	}) => Promise<ApiResult<PublishedEntry>>;
	/** For published entries. Others only exist as a draft, which can be discarded. */
	remove: (params: { revision: string }) => Promise<ApiResult<object>>;
	/** For all users. Like the functions which change comments, resolves with all comments of the entry, the oldest first. */
	loadComments: (signal?: AbortSignal) => Promise<ApiResult<EntryComments>>;
	/** `field` is a path of `getCommentFields()`. Without it, the comment is about the whole entry. */
	addComment: (params: { text: string; field?: string }) => Promise<ApiResult<EntryComments>>;
	resolveComment: (id: string) => Promise<ApiResult<EntryComments>>;
	reopenComment: (id: string) => Promise<ApiResult<EntryComments>>;
	/** Only for whoever wrote it, and editors, see `canRemove`. */
	removeComment: (id: string) => Promise<ApiResult<EntryComments>>;
	/** The published versions, the latest first. `page` starts at 1. Not found if the storage has no history. */
	loadHistory: (params: { page: number }) => Promise<ApiResult<EntryVersionsPage>>;
	/** `data` is `undefined` if the entry was deleted with this version. */
	loadVersion: (revision: string) => Promise<ApiResult<{ data?: unknown }>>;
	/** Other entries which use the entry. Reads many entries, so only load them when needed. */
	loadUsages: (signal?: AbortSignal) => Promise<ApiResult<{ usages: Array<UsageSummary> }>>;
}

export function createEntryClient(target: EditorTarget): EntryClient {
	const url =
		target.kind === "collection"
			? `/api/cms/collections/${target.collection}/entries/${target.id ?? ""}`
			: `/api/cms/singletons/${target.singleton}`;

	return {
		saveDraft: (params) => send(`${url}/draft`, "PUT", params),
		discardDraft: (params) => send(`${url}/draft`, "DELETE", params),
		requestReview: (params) => send(`${url}/review`, "POST", params),
		approve: (params) => send(`${url}/review/approve`, "POST", params),
		requestChanges: (params) => send(`${url}/review/request-changes`, "POST", params),
		withdrawReview: (params) => send(`${url}/review`, "DELETE", params),
		publish: (params) => send(`${url}/publish`, "POST", params),
		remove: (params) => send(url, "DELETE", params),
		loadComments: (signal) => send(`${url}/comments`, "GET", undefined, signal),
		addComment: (params) => send(`${url}/comments`, "POST", params),
		resolveComment: (id) => send(`${url}/comments/${id}/resolve`, "POST"),
		reopenComment: (id) => send(`${url}/comments/${id}/resolve`, "DELETE"),
		removeComment: (id) => send(`${url}/comments/${id}`, "DELETE"),
		loadHistory: ({ page }) => send(`${url}/history?page=${String(page)}`, "GET"),
		loadVersion: (revision) => send(`${url}/history/${encodeURIComponent(revision)}`, "GET"),
		loadUsages: (signal) => send(`${url}/usages`, "GET", undefined, signal),
	};
}

/**
 * Whether the site shows what was published. Without a `status`, nothing is known. Not found if there is no `deployments`
 * option.
 */
export function loadDeploymentStatus(
	publishedRevision: string,
): Promise<ApiResult<{ status?: DeploymentStatus }>> {
	return send(`/api/cms/deployments/${encodeURIComponent(publishedRevision)}`, "GET");
}

/** Reads the pixel size of an image in the browser - the server never decodes uploads. */
async function getDimensions(file: File): Promise<{ width: number; height: number } | undefined> {
	if (!file.type.startsWith("image/")) {
		return undefined;
	}

	const url = URL.createObjectURL(file);

	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		return image.naturalWidth > 0
			? { width: image.naturalWidth, height: image.naturalHeight }
			: undefined;
	} catch {
		return undefined;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** `undefined` if the browser does not support it, i.e. without https. Duplicates are not detected then. */
async function getHash(file: File): Promise<string | undefined> {
	// oxlint-disable-next-line typescript/no-unnecessary-condition
	if (globalThis.crypto.subtle == null) {
		return undefined;
	}

	const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());

	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Uploads a file: announces it, `PUT`s it - to s3 directly, or through the server - and creates its media entry. Fails
 * with `file-exists` if the media library has the same file, unless this is allowed.
 */
export async function uploadMedia(
	file: File,
	contentType: MediaContentType,
	options: { allowDuplicate?: boolean } = {},
): Promise<ApiResult<Option>> {
	const created = await send<{
		token: string;
		url: string;
		headers: Record<string, string>;
	}>("/api/cms/media/uploads", "POST", {
		filename: file.name,
		contentType,
		size: file.size,
		hash: await getHash(file),
		allowDuplicate: options.allowDuplicate,
	});

	if (!created.ok) {
		return created;
	}

	const { token, url, headers } = created.data;

	const uploaded = await fetch(url, { method: "PUT", headers, body: file });

	if (!uploaded.ok) {
		return { ok: false, error: await getError(uploaded) };
	}

	return send<Option>("/api/cms/media", "POST", {
		token,
		...(await getDimensions(file)),
	});
}
