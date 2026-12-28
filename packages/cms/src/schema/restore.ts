import type { AnyCollection, AnySingleton } from "./config.ts";
import { isRecord } from "./is-record.ts";
import { findReadOnlyChanges } from "./read-only.ts";
import { addSectionIds } from "./section-ids.ts";

function get(data: unknown, path: ReadonlyArray<string>): unknown {
	return path.reduce((value, name) => (isRecord(value) ? value[name] : undefined), data);
}

function set(data: unknown, [name, ...rest]: ReadonlyArray<string>, value: unknown): unknown {
	if (name == null) {
		return value;
	}

	const record = isRecord(data) ? data : {};

	return { ...record, [name]: set(record[name], rest, value) };
}

/**
 * An earlier version of an entry, to go on editing. Read-only fields keep their published values, since changes to them
 * are refused. Only in sections, and arrays, they are left as they were: there it is unclear which value belongs to them.
 * Safe to import in the browser.
 */
export function getRestoredData(
	descriptor: AnyCollection | AnySingleton,
	versions: { version: unknown; published: unknown },
): unknown {
	const { version, published } = versions;
	const data = addSectionIds(descriptor, version);

	return findReadOnlyChanges(descriptor, { data, previous: published })
		.map((path) => path.split("."))
		.filter((path) => !path.some((name) => /^\d+$/.test(name)))
		.reduce((result, path) => set(result, path, get(published, path)), data);
}
