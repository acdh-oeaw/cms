import type { MediaContentType } from "../media/content-types.ts";
import type { UsageSummary } from "../summaries.ts";
import type { Option } from "./options.ts";

/** The client for the api at `/api/cms`, for the browser. Requests are authenticated with the session cookie. */

export type EditorTarget =
	| { kind: "collection"; collection: string; id?: string }
	| { kind: "singleton"; singleton: string };

export interface ApiError {
	status: number;
	message?: string;
	/** When the content storage is rate limiting. */
	retryAt?: string;
	/** Why the data does not match the schema. */
	issues?: Array<{ path: string; message: string }>;
}

/** Without a connection, functions throw instead. */
export type ApiResult<TData> = { ok: false; error: ApiError } | { ok: true; data: TData };

export interface SavedDraft {
	revision: string;
	/** If someone else changed the entry too: the state of the entry, with the changes of both. */
	merged?: { data: unknown; publishedData?: unknown; isReviewRequested: boolean };
}

export interface PublishedEntry {
	revision: string;
	/** Whether changes to other languages remain, after publishing only one. */
	hasDraft: boolean;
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

	const error = (await response.json().catch(() => {
		return {};
	})) as Omit<ApiError, "status">;

	return { ok: false, error: { ...error, status: response.status } };
}

/**
 * Every change needs the `revision` it is based on, to detect conflicts: the one the entry was loaded with, or the one
 * returned by the last change.
 */
export interface EntryClient {
	/** Also creates new entries. */
	saveDraft: (params: { data: unknown; revision: string }) => Promise<ApiResult<SavedDraft>>;
	discardDraft: (params: { revision: string }) => Promise<ApiResult<object>>;
	requestReview: (params: { revision: string }) => Promise<ApiResult<{ revision: string }>>;
	withdrawReview: (params: { revision: string }) => Promise<ApiResult<{ revision: string }>>;
	publish: (params: {
		data: unknown;
		revision: string;
		/** Publishes only this language. */
		locale?: string;
	}) => Promise<ApiResult<PublishedEntry>>;
	/** For published entries. Others only exist as a draft, which can be discarded. */
	remove: (params: { revision: string }) => Promise<ApiResult<object>>;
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
		withdrawReview: (params) => send(`${url}/review`, "DELETE", params),
		publish: (params) => send(`${url}/publish`, "POST", params),
		remove: (params) => send(url, "DELETE", params),
		loadUsages: (signal) => send(`${url}/usages`, "GET", undefined, signal),
	};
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

/** Uploads a file: announces it, `PUT`s it - to s3 directly, or through the server - and creates its media entry. */
export async function uploadMedia(file: File, contentType: MediaContentType): Promise<Option> {
	const created = await send<{
		id: string;
		key: string;
		url: string;
		headers: Record<string, string>;
	}>("/api/cms/media/uploads", "POST", { filename: file.name, contentType, size: file.size });

	if (!created.ok) {
		throw new Error(created.error.message ?? "The upload could not be started.");
	}

	const { id, key, url, headers } = created.data;

	const uploaded = await fetch(url, { method: "PUT", headers, body: file });

	if (!uploaded.ok) {
		const body = (await uploaded.json().catch(() => {
			return {};
		})) as { message?: string };

		throw new Error(body.message ?? "The file could not be uploaded.");
	}

	const completed = await send<Option>("/api/cms/media", "POST", {
		id,
		key,
		filename: file.name,
		contentType,
		...(await getDimensions(file)),
	});

	if (!completed.ok) {
		throw new Error(completed.error.message ?? "The upload could not be completed.");
	}

	return completed.data;
}
