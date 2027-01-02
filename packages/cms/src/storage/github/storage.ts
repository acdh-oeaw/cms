import { createHash } from "node:crypto";

import { Result } from "better-result";

import { createPromiseCache, createSizedPromiseCache } from "../../lru.ts";
import { assertValidRef } from "../ref.ts";
import { createBlobLoader } from "./blob-loader.ts";
import { createFileLoader } from "./file-loader.ts";
import { GitHubApiError, type GitHubClient } from "../../github/client.ts";
import {
	type Author,
	ConflictError,
	type ContentStorage,
	type Ref,
	RefNotFoundError,
	type Revision,
	RevisionNotFoundError,
	defaultRefPrefix,
} from "../types.ts";

export interface GitHubStorage extends ContentStorage {
	/**
	 * Records a push to a ref, e.g. from a webhook - unless the ref is known to have moved on since,
	 * since webhooks may arrive late, or again. Must be called before invalidating cached pages, so that re-rendered
	 * pages do not read the previous revision for up to `refTtl`.
	 */
	recordPush: (ref: Ref, push: { before: Revision; after: Revision }) => Promise<void>;
	/** Paths of all files which were added, changed, or removed between two revisions, sorted. */
	diff: (from: Revision, to: Revision) => Promise<Array<string>>;
}

interface Tree {
	sha: string;
	/** Maps file paths to blob shas. */
	files: Map<string, string>;
	/** Maps blob shas to their size, in bytes. */
	sizes: Map<string, number>;
}

interface GitTreeResponse {
	sha: string;
	truncated: boolean;
	tree: Array<{ path: string; type: "blob" | "commit" | "tree"; sha: string; size?: number }>;
}

interface GitRefResponse {
	object: { sha: string };
}

interface GitCommitsResponse extends Array<{
	sha: string;
	commit: {
		author: { name: string; email: string };
		/** When the commit was applied, e.g. when a pull request was merged. */
		committer: { date: string };
	};
}> {}

function createRevisionNotFoundError(revision: Revision): RevisionNotFoundError {
	return new RevisionNotFoundError({
		message: `Revision "${revision}" does not exist.`,
		revision,
	});
}

/** How git identifies the content of a file, with sha-1, or sha-256 if the repository uses that. */
function getBlobSha(content: Uint8Array, treeSha: string): string {
	return createHash(treeSha.length === 64 ? "sha256" : "sha1")
		.update(`blob ${String(content.byteLength)}\0`)
		.update(content)
		.digest("hex");
}

/** How many versions are loaded at once. */
const versionsPerPage = 20;

interface GitShaResponse {
	sha: string;
}

/**
 * Reading uses the singular `/git/ref/`, which only matches exactly. The plural `/git/refs/` falls back to matching by
 * prefix when there is no exact match, and then returns an array - e.g. for a deleted `drafts/a` when `drafts/a-2`
 * exists. Updating uses the plural.
 */
function refPath(ref: Ref, endpoint: "ref" | "refs"): string {
	assertValidRef(ref);

	return `/git/${endpoint}/heads/${ref
		.split("/")
		.map((segment) => encodeURIComponent(segment))
		.join("/")}`;
}

/** Git cannot have a branch below another one, e.g. `main/drafts` next to `main`. */
function assertValidBranchPrefix(prefix: string, branch: string): void {
	const isBelowBranch = [branch, `${defaultRefPrefix}comments`, `${defaultRefPrefix}drafts`].some(
		(name) => prefix.startsWith(`${name}/`),
	);

	if (!prefix.endsWith("/") || isBelowBranch) {
		throw new Error(
			`The branch prefix "${prefix}" must end with a slash, and must not start with the name of another branch.`,
		);
	}

	assertValidRef(prefix.slice(0, -1));
}

/** Revisions come from requests too, but only shas are immutable - trees of e.g. branches must not be cached. */
const shaPattern = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * Github documents 409 and 422 for failed ref writes, but not which status - or message - it answers with when the ref
 * is not where the write expected it, and which when it refuses the write, e.g. because of branch protection, or a
 * ruleset. After such a failure, the ref is therefore read again: only a ref which has moved is a conflict, and a
 * refused write is thrown.
 *
 * @see {@link https://docs.github.com/en/rest/git/refs}
 */
function isRefWriteFailure(error: unknown): error is GitHubApiError {
	return GitHubApiError.is(error) && (error.status === 409 || error.status === 422);
}

/**
 * Reads content via the git data api, by revision: a revision's tree is fetched once, with all file paths and blob
 * shas, and blobs are cached by sha. A new revision therefore only costs one tree request, plus requests for the changed
 * files, in batches - which keeps well within rate limits even when every page of the site is re-rendered.
 *
 * Of other revisions than the published one, e.g. of drafts, usually only one entry is read, so that is done without the
 * tree.
 *
 * Commits are created as blobs, tree, and commit, followed by a fast-forward-only ref update, so that concurrent
 * commits conflict instead of overwriting each other.
 */
export function createGitHubStorage(params: {
	client: GitHubClient;
	/** The branch with the published content, `main` by default. */
	branch?: string;
	/**
	 * What the branches with drafts, and comments, start with, `cms/` by default. Without another one, deployments with a
	 * different `branch`, e.g. previews of a pull request, share their drafts. Must end with a slash.
	 */
	branchPrefix?: string;
	/**
	 * Recorded as committer, while the editor is recorded as author. Github uses the author as committer when this is not
	 * set.
	 */
	committer?: Author;
	/**
	 * How long a resolved ref is reused, in milliseconds, before checking it again. Pushes are announced by webhook, so
	 * this only bounds how stale content can be when a webhook is missed. Checking an unchanged ref is a conditional
	 * request, which costs no rate limit.
	 *
	 * Lists of refs, i.e. of drafts, are reused as long. There are no webhooks for these, so what another process changed
	 * is listed after this time.
	 */
	refTtl?: number;
	maxCachedTrees?: number;
	maxCachedBlobs?: number;
	/** Of other files than entries, e.g. uploaded images, in bytes. 64mb by default. */
	maxFileCacheSize?: number;
	now?: () => number;
}): GitHubStorage {
	const {
		client,
		branch = "main",
		branchPrefix = defaultRefPrefix,
		committer,
		refTtl = 10_000,
		maxCachedTrees = 20,
		maxCachedBlobs = 5000,
		maxFileCacheSize = 64 * 1024 * 1024,
		now = Date.now,
	} = params;

	/** The etag of the last response for a ref, so that checking an unchanged ref again costs no rate limit. */
	interface RefState {
		revision: Revision | undefined;
		etag?: string;
	}

	interface RefEntry {
		state: Promise<RefState>;
		expiresAt: number;
		/** Set if this process wrote the ref itself, or learned about it from a webhook. */
		known?: {
			revision: Revision | undefined;
			/** What github may still answer with. */
			previous: Revision | undefined;
			/** See `changes`. */
			change: number;
		};
	}

	interface RefListState {
		revisions: ReadonlyMap<Ref, Revision>;
		/** The last of `changes` when the list was requested. */
		change: number;
		etag?: string;
	}

	const refs = new Map<Ref, RefEntry>();
	/** Counts what is set as `known`, to tell whether a list was requested before, or after. */
	let changes = 0;
	/** By prefix. */
	const refLists = new Map<string, { state: Promise<RefListState>; expiresAt: number }>();
	const trees = createPromiseCache<Tree>({ max: maxCachedTrees });
	const blobs = createPromiseCache<string>({ max: maxCachedBlobs });
	const files = createSizedPromiseCache<Uint8Array>({
		maxSize: maxFileCacheSize,
		getSize: (content) => content.byteLength,
	});
	const loadBlob = createBlobLoader(client);
	/** By revision, and path. Only for revisions without a tree. */
	const texts = createPromiseCache<string | undefined>({ max: maxCachedBlobs });
	const loadFile = createFileLoader(client);

	assertValidRef(branch);

	if (params.branchPrefix != null) {
		assertValidBranchPrefix(params.branchPrefix, branch);
	}

	function getTree(revision: Revision): Promise<Tree> {
		if (!shaPattern.test(revision)) {
			return Promise.reject(createRevisionNotFoundError(revision));
		}

		return trees.get(revision, async () => {
			const response = await client.request<GitTreeResponse>({
				path: `/git/trees/${encodeURIComponent(revision)}?recursive=1`,
			});

			if (response == null) {
				throw createRevisionNotFoundError(revision);
			}

			/** Only happens for trees with more than 100,000 entries, or 7 mb - far beyond a website's content. */
			if (response.truncated) {
				throw new Error(`Tree of revision "${revision}" is too large to be fetched at once.`);
			}

			const paths = new Map<string, string>();
			const sizes = new Map<string, number>();

			for (const item of response.tree) {
				if (item.type === "blob") {
					paths.set(item.path, item.sha);
					sizes.set(item.sha, item.size ?? 0);
				}
			}

			return { sha: response.sha, files: paths, sizes };
		});
	}

	async function readFromTree(revision: Revision, path: string): Promise<string | undefined> {
		const tree = await getTree(revision);
		const sha = tree.files.get(path);

		return sha != null ? blobs.get(sha, () => loadBlob(sha, tree.sizes.get(sha) ?? 0)) : undefined;
	}

	/** Whether many entries are likely to be read, or the tree is there anyway. */
	async function shouldUseTree(revision: Revision): Promise<boolean> {
		if (trees.has(revision)) {
			return true;
		}

		const published = await refs.get(branch)?.state.catch(() => undefined);

		return published?.revision === revision || trees.has(revision);
	}

	async function readText(revision: Revision, path: string): Promise<string | undefined> {
		if (!shaPattern.test(revision)) {
			throw createRevisionNotFoundError(revision);
		}

		if (await shouldUseTree(revision)) {
			return readFromTree(revision, path);
		}

		return texts.get(`${revision}:${path}`, async () => {
			const response = await loadFile(revision, path);

			switch (response.status) {
				case "no-file": {
					return undefined;
				}

				case "no-revision": {
					throw createRevisionNotFoundError(revision);
				}

				case "ok": {
					return response.text;
				}

				case "unreadable": {
					return readFromTree(revision, path);
				}
			}
		});
	}

	/**
	 * Github may answer with the previous revision for a few seconds after a ref changed, e.g. right after deleting a
	 * draft. What this process wrote itself - or learned from a webhook - is therefore trusted for longer than `refTtl`.
	 */
	const knownRefTtl = Math.max(refTtl, 30_000);

	/** Without a revision, the ref was deleted. */
	function setRevision(
		ref: Ref,
		revision: Revision | undefined,
		previous: Revision | undefined,
	): void {
		changes += 1;
		refs.set(ref, {
			state: Promise.resolve({ revision }),
			expiresAt: now() + knownRefTtl,
			known: { revision, previous, change: changes },
		});
	}

	/**
	 * Whether a listed revision is from before the known change of its ref, i.e. github has not caught up yet. Otherwise,
	 * another process has changed the ref since.
	 */
	async function isOutdated(
		listed: Revision,
		{ revision, previous }: NonNullable<RefEntry["known"]>,
	): Promise<boolean> {
		if (listed === previous) {
			return true;
		}

		/** Of a deleted ref, only what it pointed to is known. */
		const latest = revision ?? previous;

		return latest != null && (await getMergeBase(listed, latest)) === listed;
	}

	function loadRefList(prefix: string): Promise<RefListState> {
		const cached = refLists.get(prefix);
		const change = changes;

		const state = (async (): Promise<RefListState> => {
			const previous = await cached?.state.catch(() => undefined);
			/** Matches by prefix, unlike `/git/ref/`. Returns an empty array when nothing matches. */
			const response = await client.requestConditional<
				Array<{ ref: string; object: { sha: string } }>
			>({
				path: `/git/matching-refs/heads/${prefix
					.split("/")
					.map((segment) => encodeURIComponent(segment))
					.join("/")}`,
				etag: previous?.etag,
			});

			switch (response.status) {
				case "not-modified": {
					return { ...previous!, change };
				}

				case "not-found": {
					return { revisions: new Map(), change };
				}

				case "ok": {
					return {
						revisions: new Map(
							response.data.map((item) => [
								item.ref.replace(/^refs\/heads\//, ""),
								item.object.sha,
							]),
						),
						change,
						etag: response.etag,
					};
				}
			}
		})();

		const entry = { state, expiresAt: now() + refTtl };

		refLists.set(prefix, entry);

		state.catch(() => {
			if (refLists.get(prefix) === entry) {
				refLists.delete(prefix);
			}
		});

		return state;
	}

	async function getMergeBase(a: Revision, b: Revision): Promise<Revision | undefined> {
		/** `per_page=1` keeps the response small - only the merge base is needed, not the commits in between. */
		const response = await client.request<{ merge_base_commit: { sha: string } }>({
			path: `/compare/${encodeURIComponent(a)}...${encodeURIComponent(b)}?per_page=1`,
		});

		return response?.merge_base_commit.sha;
	}

	/** Reads a ref past the cache, which is dropped - e.g. after a failed write. */
	async function fetchRevision(ref: Ref): Promise<Revision | undefined> {
		refs.delete(ref);
		/** These may be older than what was known about the ref. */
		refLists.clear();

		const response = await client.request<GitRefResponse>({ path: refPath(ref, "ref") });

		return response?.object.sha;
	}

	return {
		name: "github",

		publishedRef: branch,
		refPrefix: branchPrefix,

		async recordPush(ref, { before, after }) {
			const known = (await refs.get(ref)?.state.catch(() => undefined))?.revision;

			if (known === after) {
				return;
			}

			let latest = after;

			try {
				const head = await fetchRevision(ref);

				/** Github may still answer with an earlier revision. Anything else is newer, e.g. after a force push. */
				if (
					head != null &&
					head !== after &&
					head !== before &&
					(await getMergeBase(after, head)) !== head
				) {
					latest = head;
				}

				/** What this process committed itself, which github may not answer with yet either. */
				if (
					known != null &&
					known !== latest &&
					known !== before &&
					(await getMergeBase(latest, known)) === latest
				) {
					latest = known;
				}
			} catch {
				/** The push itself is still the best guess, and `refTtl` bounds how long a wrong one is used. */
			}

			setRevision(ref, latest, before);
		},

		resolve(ref) {
			const cached = refs.get(ref);

			if (cached != null && cached.expiresAt > now()) {
				return cached.state.then((state) => state.revision);
			}

			const state = (async (): Promise<RefState> => {
				const previous = await cached?.state.catch(() => undefined);
				const response = await client.requestConditional<GitRefResponse>({
					path: refPath(ref, "ref"),
					etag: previous?.revision != null ? previous.etag : undefined,
				});

				switch (response.status) {
					case "not-modified": {
						return previous!;
					}

					case "not-found": {
						return { revision: undefined };
					}

					case "ok": {
						return { revision: response.data.object.sha, etag: response.etag };
					}
				}
			})();

			const entry = { state, expiresAt: now() + refTtl };

			refs.set(ref, entry);

			state.catch(() => {
				if (refs.get(ref) === entry) {
					refs.delete(ref);
				}
			});

			return state.then((state) => state.revision);
		},

		async read(revision, path) {
			const text = await readText(revision, `${path}/index.json`);

			return text != null ? (JSON.parse(text) as unknown) : undefined;
		},

		async readFile(revision, path) {
			const tree = await getTree(revision);
			const sha = tree.files.get(path);

			/** Anyone can request uploaded files, and must not use up the rate limit which editing depends on. */
			return sha != null
				? files.get(sha, () =>
						client.request<Uint8Array>({ path: `/git/blobs/${sha}`, raw: "bytes" }),
					)
				: undefined;
		},

		async list(revision, directory) {
			const tree = await getTree(revision);
			const prefix = `${directory}/`;
			const names: Array<string> = [];

			for (const path of tree.files.keys()) {
				if (!path.startsWith(prefix) || !path.endsWith("/index.json")) {
					continue;
				}

				const name = path.slice(prefix.length, -"/index.json".length);

				if (name !== "" && !name.includes("/")) {
					names.push(name);
				}
			}

			return names.toSorted();
		},

		async commit({ ref, expectedRevision, changes, message, author }) {
			if (changes.length === 0) {
				return Result.ok(expectedRevision);
			}

			const base = await getTree(expectedRevision);

			/** Keyed by path, so that a later change to the same file wins, e.g. a put after a delete of its entry. */
			const entries = new Map<
				string,
				{ path: string; mode: "100644"; type: "blob"; content?: string; sha?: string | null }
			>();
			/** Of uploaded files, in bytes. */
			const fileSizes = new Map<string, number>();

			for (const change of changes) {
				switch (change.type) {
					case "put": {
						const path = `${change.path}/index.json`;
						const content = `${JSON.stringify(change.data, null, "\t")}\n`;
						entries.set(path, { path, mode: "100644", type: "blob", content });
						break;
					}

					case "put-file": {
						/**
						 * The tree api only takes utf-8 content inline, so binary files are uploaded as blobs first - one by one,
						 * to keep memory bounded.
						 */
						// oxlint-disable-next-line no-await-in-loop
						const blob = await client.request<GitShaResponse>({
							method: "POST",
							path: "/git/blobs",
							body: { content: Buffer.from(change.content).toString("base64"), encoding: "base64" },
						});
						/** Read again right away, e.g. to complete an upload. */
						// oxlint-disable-next-line no-await-in-loop
						await files.get(blob!.sha, () => Promise.resolve(change.content));
						fileSizes.set(blob!.sha, change.content.byteLength);
						entries.set(change.path, {
							path: change.path,
							mode: "100644",
							type: "blob",
							sha: blob!.sha,
						});
						break;
					}

					case "delete": {
						/** Deletes every file of the entry directory, e.g. also co-located assets. */
						for (const path of base.files.keys()) {
							if (path.startsWith(`${change.path}/`)) {
								entries.set(path, { path, mode: "100644", type: "blob", sha: null });
							}
						}
						break;
					}
				}
			}

			const tree = await client.request<GitShaResponse>({
				method: "POST",
				path: "/git/trees",
				body: { base_tree: base.sha, tree: [...entries.values()] },
			});

			const commit = await client.request<GitShaResponse>({
				method: "POST",
				path: "/git/commits",
				body: { message, tree: tree!.sha, parents: [expectedRevision], author, committer },
			});

			/** Read again right away, by the next page. All changes are known, so nothing has to be downloaded. */
			const next: Tree = {
				sha: tree!.sha,
				files: new Map(base.files),
				sizes: new Map(base.sizes),
			};

			for (const { path, content, sha } of entries.values()) {
				if (content != null) {
					const bytes = Buffer.from(content);
					const blobSha = getBlobSha(bytes, base.sha);

					next.files.set(path, blobSha);
					next.sizes.set(blobSha, bytes.byteLength);
					void blobs.get(blobSha, () => Promise.resolve(content));
				} else if (sha != null) {
					next.files.set(path, sha);
					next.sizes.set(sha, fileSizes.get(sha) ?? 0);
				} else {
					next.files.delete(path);
				}
			}

			void trees.get(commit!.sha, () => Promise.resolve(next));

			try {
				const updated = await client.request<GitRefResponse>({
					method: "PATCH",
					path: refPath(ref, "refs"),
					body: { sha: commit!.sha, force: false },
				});

				if (updated == null) {
					throw new RefNotFoundError({ message: `Ref "${ref}" does not exist.`, ref });
				}
			} catch (error) {
				/** E.g. "Update is not a fast forward": the ref has moved on since `expectedRevision`, or was deleted. */
				if (isRefWriteFailure(error) && (await fetchRevision(ref)) !== expectedRevision) {
					return Result.err(
						new ConflictError({
							message: `Ref "${ref}" has changed since revision "${expectedRevision}".`,
							ref,
							expectedRevision,
						}),
					);
				}

				throw error;
			}

			setRevision(ref, commit!.sha, expectedRevision);

			return Result.ok(commit!.sha);
		},

		async listRefs(prefix, { isFresh = false } = {}) {
			const cached = refLists.get(prefix);
			const { revisions, change } = await (!isFresh && cached != null && cached.expiresAt > now()
				? cached.state
				: loadRefList(prefix));
			const result = new Map(revisions);

			/** May be newer than the list, and than what github answers with for a few seconds, see `knownRefTtl`. */
			for (const [ref, entry] of [...refs]) {
				const { known, expiresAt } = entry;

				if (known == null || expiresAt <= now() || !ref.startsWith(prefix)) {
					continue;
				}

				const listed = revisions.get(ref);

				/**
				 * A ref which is missing in the list may have been deleted by another process, or not be listed yet. It is kept,
				 * since a draft too many is safer than one too few, e.g. when looking for usages of a file.
				 */
				if (
					listed != null &&
					listed !== known.revision &&
					known.change <= change &&
					// oxlint-disable-next-line no-await-in-loop
					!(await isOutdated(listed, known))
				) {
					if (refs.get(ref) === entry) {
						refs.set(ref, {
							state: Promise.resolve({ revision: listed }),
							expiresAt: now() + refTtl,
						});
					}

					continue;
				}

				if (known.revision != null) {
					result.set(ref, known.revision);
				} else {
					result.delete(ref);
				}
			}

			return [...result]
				.map(([ref, revision]) => {
					return { ref, revision };
				})
				.toSorted((a, b) => (a.ref < b.ref ? -1 : 1));
		},

		async createRef(ref, revision) {
			assertValidRef(ref);

			try {
				await client.request({
					method: "POST",
					path: "/git/refs",
					body: { ref: `refs/heads/${ref}`, sha: revision },
				});
			} catch (error) {
				/** E.g. "Reference already exists". */
				if (isRefWriteFailure(error) && (await fetchRevision(ref)) !== undefined) {
					return Result.err(
						new ConflictError({
							message: `Ref "${ref}" already exists.`,
							ref,
							expectedRevision: revision,
						}),
					);
				}

				throw error;
			}

			setRevision(ref, revision, undefined);

			return Result.ok(undefined);
		},

		async deleteRef(ref) {
			const previous = (await refs.get(ref)?.state.catch(() => undefined))?.revision;

			try {
				await client.request({ method: "DELETE", path: refPath(ref, "refs") });
			} catch (error) {
				/** E.g. "Reference does not exist". */
				if (!isRefWriteFailure(error) || (await fetchRevision(ref)) !== undefined) {
					throw error;
				}
			}

			setRevision(ref, undefined, previous);
		},

		getMergeBase,

		async listVersions({ revision, path, page }) {
			const query = new URLSearchParams({
				sha: revision,
				path: `${path}/index.json`,
				per_page: String(versionsPerPage),
				page: String(page),
			});
			const commits =
				(await client.request<GitCommitsResponse>({ path: `/commits?${String(query)}` })) ?? [];

			return {
				versions: commits.map(({ sha, commit }) => {
					const { name, email } = commit.author;

					return { revision: sha, author: { name, email }, at: commit.committer.date };
				}),
				hasMore: commits.length === versionsPerPage,
			};
		},

		async diff(from, to) {
			const [before, after] = await Promise.all([getTree(from), getTree(to)]);
			const paths = new Set<string>();

			for (const [path, sha] of before.files) {
				if (after.files.get(path) !== sha) {
					paths.add(path);
				}
			}

			for (const path of after.files.keys()) {
				if (!before.files.has(path)) {
					paths.add(path);
				}
			}

			return [...paths].toSorted();
		},
	};
}
