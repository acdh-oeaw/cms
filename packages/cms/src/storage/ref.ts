import type { Ref } from "./types.ts";

/**
 * Refs become part of paths, and of urls, which drop `.` and `..` segments - and would then lead to another ref, or
 * out of the repository. Adapters call this for every ref, whoever built it.
 */
export function assertValidRef(ref: Ref): void {
	if (ref.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
		throw new Error(`Ref "${ref}" is not valid.`);
	}
}
