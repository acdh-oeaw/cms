import type { VersionSummary } from "../summaries.ts";
import { type ApiError, type ApiResult, type EditorTarget, createEntryClient } from "./client.ts";
import { type Store, createStore } from "./store.ts";

export interface EntryHistoryState {
	/** The latest first. `undefined` until they are loaded. */
	versions: ReadonlyArray<VersionSummary> | undefined;
	/** Whether there are earlier ones, see `loadMore()`. */
	hasMore: boolean;
	isLoading: boolean;
	/** The one which is looked at. `data` is `undefined` if the entry was deleted with it. */
	selected: { version: VersionSummary; data: unknown } | undefined;
	/** Of the last request. `network` without a connection. */
	error: ApiError | { code: "network" } | undefined;
}

/** None of these throw, see `error`. */
export interface EntryHistoryActions {
	/** Starts again with the latest version, e.g. after something was published. */
	load: () => Promise<void>;
	loadMore: () => Promise<void>;
	/** Loads the data of a version, or goes back to the list without one. */
	select: (version: VersionSummary | undefined) => Promise<void>;
}

export interface EntryHistoryStore extends EntryHistoryActions, Store<EntryHistoryState> {}

/**
 * The published versions of an entry, without any ui, and for any framework. Pass the `data` of one to `restore()` of the
 * editor. Not all storages have a history, see `hasHistory` of the editor.
 */
export function createEntryHistoryStore(target: EditorTarget): EntryHistoryStore {
	const client = createEntryClient(target);
	const { getState, subscribe, update } = createStore<EntryHistoryState>({
		versions: undefined,
		hasMore: false,
		isLoading: false,
		selected: undefined,
		error: undefined,
	});
	let page = 0;
	/** Only the last request counts, e.g. if another version is selected while one loads. */
	let latest = 0;

	async function send<TData>(
		request: () => Promise<ApiResult<TData>>,
		getChanges: (data: TData) => Partial<EntryHistoryState>,
	): Promise<void> {
		latest += 1;
		const current = latest;
		update({ isLoading: true, error: undefined });

		const result = await request().catch(() => {
			return { ok: false as const, error: { code: "network" as const } };
		});

		if (current === latest) {
			update({
				isLoading: false,
				...(result.ok ? getChanges(result.data) : { error: result.error }),
			});
		}
	}

	function loadPage(next: number): Promise<void> {
		return send(
			() => client.loadHistory({ page: next }),
			({ versions, hasMore }) => {
				const previous = next === 1 ? [] : (getState().versions ?? []);
				const known = new Set(previous.map(({ revision }) => revision));
				page = next;

				/** Pages move if something is published in between. */
				return {
					versions: [...previous, ...versions.filter(({ revision }) => !known.has(revision))],
					hasMore,
				};
			},
		);
	}

	return {
		getState,
		subscribe,

		load() {
			update({ selected: undefined });

			return loadPage(1);
		},

		loadMore: () => loadPage(page + 1),

		async select(version) {
			if (version == null) {
				latest += 1;
				update({ selected: undefined, isLoading: false, error: undefined });
				return;
			}

			await send(
				() => client.loadVersion(version.revision),
				({ data }) => {
					return { selected: { version, data } };
				},
			);
		},
	};
}
