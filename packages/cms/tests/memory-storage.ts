import { Result } from "better-result";

import type { ContentStorage } from "../src/storage/types.ts";

/** Written against the public interface only, without any of the package's adapters. */
export function createMemoryStorage(files: Readonly<Record<string, unknown>> = {}): ContentStorage {
	const refs = new Map([["main", "0"]]);
	const revisions = new Map<string, ReadonlyMap<string, unknown>>([
		["0", new Map(Object.entries(files))],
	]);

	return {
		name: "memory",
		publishedRef: "main",
		resolve: (ref) => Promise.resolve(refs.get(ref)),
		read: (revision, path) => Promise.resolve(revisions.get(revision)?.get(path)),
		readFile: () => Promise.resolve(undefined),
		list(revision, path) {
			const paths = [...(revisions.get(revision)?.keys() ?? [])];

			return Promise.resolve(
				paths
					.filter((item) => item.startsWith(`${path}/`))
					.map((item) => item.slice(path.length + 1)),
			);
		},
		commit({ ref, expectedRevision, changes }) {
			const files = new Map(revisions.get(expectedRevision));

			for (const change of changes) {
				if (change.type === "put") {
					files.set(change.path, change.data);
				} else {
					files.delete(change.path);
				}
			}

			const revision = String(revisions.size);
			revisions.set(revision, files);
			refs.set(ref, revision);

			return Promise.resolve(Result.ok(revision));
		},
		listRefs: (prefix) =>
			Promise.resolve(
				[...refs]
					.filter(([ref]) => ref.startsWith(prefix))
					.map(([ref, revision]) => {
						return { ref, revision };
					}),
			),
		createRef(ref, revision) {
			refs.set(ref, revision);

			return Promise.resolve(Result.ok(undefined));
		},
		deleteRef(ref) {
			refs.delete(ref);

			return Promise.resolve();
		},
		getMergeBase: () => Promise.resolve("0"),
	};
}
