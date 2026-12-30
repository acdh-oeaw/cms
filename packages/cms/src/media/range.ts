export interface ByteRange {
	start: number;
	/** Not included. */
	end: number;
}

/**
 * Parses a `Range` header, for a file of `size` bytes. Returns `undefined` if it should be ignored, i.e. when it is not
 * valid, or asks for several ranges, and `unsatisfiable` if it starts after the end of the file.
 *
 * @see {@link https://www.rfc-editor.org/rfc/rfc9110#name-range-requests}
 */
export function parseRange(
	header: string | null,
	size: number,
): ByteRange | "unsatisfiable" | undefined {
	const match = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? "");

	if (match == null) {
		return undefined;
	}

	const [, first = "", last = ""] = match;

	if (first === "") {
		if (last === "") {
			return undefined;
		}

		/** The last bytes of the file. */
		const length = Math.min(Number(last), size);

		return length > 0 ? { start: size - length, end: size } : "unsatisfiable";
	}

	const start = Number(first);

	if (last !== "" && Number(last) < start) {
		return undefined;
	}

	return start < size
		? { start, end: last !== "" ? Math.min(Number(last) + 1, size) : size }
		: "unsatisfiable";
}
