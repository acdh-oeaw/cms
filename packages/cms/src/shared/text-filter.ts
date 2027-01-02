/** Without accents, so that e.g. "osterreich" finds "Österreich". */
function normalize(value: string): string {
	return value.normalize("NFKD").replaceAll(/\p{M}/gu, "").toLowerCase();
}

/** Matches texts which have all words of the query, in any order. */
export function createTextFilter(query: string): (text: string) => boolean {
	const words = normalize(query).split(/\s+/).filter(Boolean);

	return (text) => {
		const normalized = normalize(text);

		return words.every((word) => normalized.includes(word));
	};
}
