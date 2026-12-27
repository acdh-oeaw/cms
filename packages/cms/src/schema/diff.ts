/** Compares lists, and texts. Safe to import in the browser. */

export interface DiffPart<T> {
	type: "added" | "removed" | "same";
	items: Array<T>;
}

/** Larger lists, without what is the same at the start and end, are shown as replaced, instead of blocking the browser. */
const maxComparisons = 1_000_000;

/** The shortest way from `before` to `after`. What was removed goes before what was added in its place. */
export function diffItems<T>(
	before: ReadonlyArray<T>,
	after: ReadonlyArray<T>,
	isSame: (a: T, b: T) => boolean = Object.is,
): Array<DiffPart<T>> {
	const parts: Array<DiffPart<T>> = [];

	function add(type: DiffPart<T>["type"], items: ReadonlyArray<T>): void {
		if (items.length === 0) {
			return;
		}

		if (parts.at(-1)?.type === type) {
			parts.at(-1)!.items.push(...items);
		} else {
			parts.push({ type, items: [...items] });
		}
	}

	const maxLength = Math.min(before.length, after.length);
	let start = 0;
	let end = 0;

	while (start < maxLength && isSame(before[start]!, after[start]!)) {
		start += 1;
	}

	while (end < maxLength - start && isSame(before.at(-1 - end)!, after.at(-1 - end)!)) {
		end += 1;
	}

	const a = before.slice(start, before.length - end);
	const b = after.slice(start, after.length - end);

	add("same", before.slice(0, start));

	if (a.length * b.length > maxComparisons) {
		add("removed", a);
		add("added", b);
	} else {
		/** The length of the longest common subsequence of `a` from `i`, and `b` from `j`. */
		const width = b.length + 1;
		const lengths = new Uint32Array((a.length + 1) * width);
		const getLength = (i: number, j: number): number => lengths[i * width + j]!;

		for (let i = a.length - 1; i >= 0; i -= 1) {
			for (let j = b.length - 1; j >= 0; j -= 1) {
				lengths[i * width + j] = isSame(a[i]!, b[j]!)
					? getLength(i + 1, j + 1) + 1
					: Math.max(getLength(i + 1, j), getLength(i, j + 1));
			}
		}

		let i = 0;
		let j = 0;
		let removed: Array<T> = [];
		let added: Array<T> = [];

		while (i < a.length || j < b.length) {
			if (i < a.length && j < b.length && isSame(a[i]!, b[j]!)) {
				add("removed", removed);
				add("added", added);
				removed = [];
				added = [];
				add("same", [a[i]!]);
				i += 1;
				j += 1;
			} else if (j >= b.length || (i < a.length && getLength(i + 1, j) >= getLength(i, j + 1))) {
				removed.push(a[i]!);
				i += 1;
			} else {
				added.push(b[j]!);
				j += 1;
			}
		}

		add("removed", removed);
		add("added", added);
	}

	add("same", before.slice(before.length - end));

	return parts;
}

export interface TextDiffPart {
	type: DiffPart<string>["type"];
	text: string;
}

function getWords(text: string): Array<string> {
	/** Also finds words in languages which are written without spaces. */
	return Array.from(
		new Intl.Segmenter(undefined, { granularity: "word" }).segment(text),
		({ segment }) => segment,
	);
}

/** Compares texts word by word. */
export function diffText(before: string, after: string): Array<TextDiffPart> {
	const parts = diffItems(getWords(before), getWords(after)).map(({ type, items }) => {
		return { type, text: items.join("") };
	});
	const result: Array<TextDiffPart> = [];
	let removed = "";
	let added = "";

	function flush(): void {
		if (removed !== "") {
			result.push({ type: "removed", text: removed });
		}

		if (added !== "") {
			result.push({ type: "added", text: added });
		}

		removed = "";
		added = "";
	}

	for (const [index, { type, text }] of parts.entries()) {
		/** Words which are replaced in a row are easier to read as one change, including the spaces between them. */
		const isBetweenChanges =
			type === "same" && text.trim() === "" && index > 0 && index < parts.length - 1;

		if (type === "removed" || isBetweenChanges) {
			removed += text;
		}

		if (type === "added" || isBetweenChanges) {
			added += text;
		}

		if (type === "same" && !isBetweenChanges) {
			flush();
			result.push({ type, text });
		}
	}

	flush();

	return result;
}
