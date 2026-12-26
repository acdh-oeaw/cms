function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

/** Compares json values. Ignores the order of keys, and whether optional values are missing, or `undefined`. Safe to import in the
 * browser. */
export function isEqual(a: unknown, b: unknown): boolean {
	if (Array.isArray(a) && Array.isArray(b)) {
		return a.length === b.length && a.every((item, index) => isEqual(item, b[index]));
	}

	if (isRecord(a) && isRecord(b)) {
		return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
			isEqual(a[key], b[key]),
		);
	}

	return Object.is(a, b);
}
