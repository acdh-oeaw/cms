import { Result, TaggedError } from "better-result";
import * as v from "valibot";

import type { AnyCollection, AnySingleton, Config } from "./schema/config.ts";
import { EntryIdSchema } from "./schema/fields.ts";
import { getFieldValue } from "./schema/translations.ts";

/** An entry of a collection, or a singleton. May come from a request, so it can be anything until it is resolved. */
export type EntryTarget =
	{ kind: "collection"; collection: string; id: string } | { kind: "singleton"; singleton: string };

export class EntryNotFoundError extends TaggedError("EntryNotFoundError")<{
	readonly code: "no-comment" | "no-draft" | "no-review" | "not-found";
	readonly message: string;
}> {}

declare const resolved: unique symbol;

/**
 * A target which exists in the config, and has a valid id. Paths, and refs, are only built from these: `resolveTarget()`
 * is the only way to get one, so the check cannot be forgotten.
 */
export interface ResolvedTarget {
	/** Only exists in types. */
	readonly [resolved]: true;
	readonly target: EntryTarget;
	/** Entry directory, e.g. `content/news/my-post`. */
	readonly path: string;
	readonly descriptor: AnyCollection | AnySingleton;
	/** A short, human-readable name, e.g. for commit messages. */
	readonly getLabel: (data: unknown) => string;
}

function createResolvedTarget(params: Omit<ResolvedTarget, typeof resolved>): ResolvedTarget {
	return params as ResolvedTarget;
}

function createNotFoundError(message: string): Result<never, EntryNotFoundError> {
	return Result.err(new EntryNotFoundError({ code: "not-found", message }));
}

export function resolveTarget(
	config: Config,
	target: EntryTarget,
): Result<ResolvedTarget, EntryNotFoundError> {
	if (target.kind === "singleton") {
		const singleton = Object.hasOwn(config.singletons, target.singleton)
			? config.singletons[target.singleton]
			: undefined;

		if (singleton == null) {
			return createNotFoundError(`Unknown singleton "${target.singleton}".`);
		}

		return Result.ok(
			createResolvedTarget({
				target,
				path: singleton.path,
				descriptor: singleton,
				getLabel: () => singleton.label,
			}),
		);
	}

	const collection = Object.hasOwn(config.collections, target.collection)
		? config.collections[target.collection]
		: undefined;

	if (collection == null) {
		return createNotFoundError(`Unknown collection "${target.collection}".`);
	}

	if (!v.is(EntryIdSchema, target.id)) {
		return createNotFoundError("There is no entry with this id.");
	}

	const { id } = target;

	return Result.ok(
		createResolvedTarget({
			target,
			path: `${collection.path}/${id}`,
			descriptor: collection,
			getLabel(data) {
				const value = getFieldValue(collection, data, collection.slug.from);

				return typeof value === "string" && value.trim() !== ""
					? `${target.collection} "${value}"`
					: `${target.collection} "${id}"`;
			},
		}),
	);
}

/** Identifies a target, e.g. as key of a map. Not a path, or ref. */
export function getTargetKey(target: EntryTarget): string {
	return JSON.stringify(
		target.kind === "collection"
			? [target.kind, target.collection, target.id]
			: [target.kind, target.singleton],
	);
}
