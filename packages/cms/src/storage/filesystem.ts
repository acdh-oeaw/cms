import { access, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";

import { Result } from "better-result";

import {
	ConflictError,
	type ContentStorage,
	type Ref,
	RefNotFoundError,
	type Revision,
} from "./types.ts";
import { assertValidRef } from "./ref.ts";

/** The working tree itself. */
const publishedRef: Ref = "main";

/** The working tree has no history, so `main` only ever has one revision. */
const workingTreeRevision: Revision = "working-tree";

const branchRevisionPrefix = "branch:";

/** Marks a directory below `.cms/refs/` as a branch, since branch names may contain slashes. */
const refMarker = ".ref";

/** Entry paths and ref names are built from url segments, so they must never escape their root directory. */
function resolveWithin(base: string, relative: string): string {
	const resolved = path.resolve(base, relative);

	if (resolved !== base && !resolved.startsWith(`${base}${path.sep}`)) {
		throw new Error(`Path "${relative}" is outside of the content root.`);
	}

	return resolved;
}

async function ignoreMissing<T>(promise: Promise<T>): Promise<T | undefined> {
	try {
		return await promise;
	} catch (error) {
		const { code } = error as { code?: string };

		if (code === "ENOENT" || code === "ENOTDIR") {
			return undefined;
		}

		throw error;
	}
}

async function fileExists(file: string): Promise<boolean> {
	return (await ignoreMissing(access(file).then(() => true))) ?? false;
}

async function write(file: string, content: Uint8Array | string): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, content);
}

async function listDirectory(directory: string): Promise<Array<string>> {
	const names = (await ignoreMissing(readdir(directory))) ?? [];
	const hasEntry = await Promise.all(
		names.map((name) => fileExists(path.join(directory, name, "index.json"))),
	);

	return names.filter((_, index) => hasEntry[index]);
}

/**
 * Reads and writes the working tree of a local checkout, for development and tests. Has no history: reads always see
 * the current files, commits never conflict, and are applied change by change, so they are not atomic either.
 *
 * Other refs than `main` - e.g. drafts - are overlays in `.cms/refs/<ref>/`: they hold only the entries changed on that
 * ref, and read everything else from the working tree. Deleting on them only works for paths which are not in the
 * working tree - an overlay cannot hide what is there.
 */
export function createFilesystemStorage(params: { root: string }): ContentStorage {
	const root = path.resolve(params.root);
	const refsRoot = path.join(root, ".cms", "refs");

	function getRefDirectory(ref: Ref): string {
		assertValidRef(ref);

		return resolveWithin(refsRoot, ref);
	}

	/** The directories a revision reads `entryPath` from, in order of precedence. */
	function getDirectories(revision: Revision, entryPath: string): Array<string> {
		const directory = resolveWithin(root, entryPath);

		if (!revision.startsWith(branchRevisionPrefix)) {
			return [directory];
		}

		const ref = revision.slice(branchRevisionPrefix.length);

		return [resolveWithin(getRefDirectory(ref), entryPath), directory];
	}

	async function refExists(ref: Ref): Promise<boolean> {
		return fileExists(path.join(getRefDirectory(ref), refMarker));
	}

	return {
		name: "filesystem",

		publishedRef,

		async resolve(ref) {
			if (ref === publishedRef) {
				return workingTreeRevision;
			}

			return (await refExists(ref)) ? `${branchRevisionPrefix}${ref}` : undefined;
		},

		async read(revision, entryPath) {
			for (const directory of getDirectories(revision, entryPath)) {
				// oxlint-disable-next-line no-await-in-loop
				const content = await ignoreMissing(readFile(path.join(directory, "index.json"), "utf-8"));

				if (content !== undefined) {
					return JSON.parse(content) as unknown;
				}
			}

			return undefined;
		},

		async readFile(revision, filePath) {
			const directory = path.dirname(filePath);

			for (const base of getDirectories(revision, directory)) {
				// oxlint-disable-next-line no-await-in-loop
				const content = await ignoreMissing(readFile(path.join(base, path.basename(filePath))));

				if (content !== undefined) {
					return new Uint8Array(content);
				}
			}

			return undefined;
		},

		async list(revision, directory) {
			const names = await Promise.all(
				getDirectories(revision, directory).map((item) => listDirectory(item)),
			);

			return [...new Set(names.flat())].toSorted();
		},

		async commit({ ref, changes }) {
			const base = ref === publishedRef ? root : getRefDirectory(ref);

			if (ref !== publishedRef && !(await refExists(ref))) {
				throw new RefNotFoundError({ message: `Ref "${ref}" does not exist.`, ref });
			}

			/** Sequentially, since changes are ordered - e.g. deleting an entry directory, then writing a file into it. */
			for (const change of changes) {
				switch (change.type) {
					case "put": {
						// oxlint-disable-next-line no-await-in-loop
						await write(
							path.join(resolveWithin(base, change.path), "index.json"),
							`${JSON.stringify(change.data, null, "\t")}\n`,
						);
						break;
					}

					case "put-file": {
						// oxlint-disable-next-line no-await-in-loop
						await write(resolveWithin(base, change.path), change.content);
						break;
					}

					case "delete": {
						if (
							ref !== publishedRef &&
							// oxlint-disable-next-line no-await-in-loop
							(await stat(resolveWithin(root, change.path)).catch(() => undefined)) != null
						) {
							throw new Error(
								"The filesystem storage does not support deleting entries of main on other refs.",
							);
						}

						// oxlint-disable-next-line no-await-in-loop
						await rm(resolveWithin(base, change.path), { force: true, recursive: true });
						break;
					}
				}
			}

			return Result.ok(
				ref === publishedRef ? workingTreeRevision : `${branchRevisionPrefix}${ref}`,
			);
		},

		async listRefs(prefix) {
			const files = (await ignoreMissing(readdir(refsRoot, { recursive: true }))) ?? [];
			const refs = files
				.filter((file) => path.basename(file) === refMarker)
				.map((file) => path.dirname(file).split(path.sep).join("/"))
				.filter((ref) => ref.startsWith(prefix))
				.map((ref) => {
					return { ref, revision: `${branchRevisionPrefix}${ref}` };
				});

			return refs.toSorted((a, b) => a.ref.localeCompare(b.ref));
		},

		async createRef(ref, revision) {
			if (ref === publishedRef || (await refExists(ref))) {
				return Result.err(
					new ConflictError({
						message: `Ref "${ref}" already exists.`,
						ref,
						expectedRevision: revision,
					}),
				);
			}

			await mkdir(getRefDirectory(ref), { recursive: true });
			await write(path.join(getRefDirectory(ref), refMarker), "");

			return Result.ok(undefined);
		},

		async deleteRef(ref) {
			if (ref === publishedRef) {
				throw new Error(`Ref "${publishedRef}" cannot be deleted.`);
			}

			await rm(getRefDirectory(ref), { force: true, recursive: true });
		},

		getMergeBase() {
			/** Every overlay branches off the working tree. */
			return Promise.resolve(workingTreeRevision);
		},
	};
}
