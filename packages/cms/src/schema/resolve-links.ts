import { type RichTextMark, parseEntryLink } from "./rich-text.ts";

/** Calls `visit` for every link of rich text anywhere in `value`. Returns a copy, without the links it returns `undefined` for. */
function mapLinks(
	value: unknown,
	visit: (mark: RichTextMark) => RichTextMark | undefined,
): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => mapLinks(item, visit));
	}

	if (typeof value !== "object" || value == null) {
		return value;
	}

	if ("type" in value && value.type === "text" && "marks" in value && Array.isArray(value.marks)) {
		return {
			...value,
			marks: (value.marks as Array<RichTextMark>).flatMap((mark) => {
				return mark.type === "link" ? (visit(mark) ?? []) : mark;
			}),
		};
	}

	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [key, mapLinks(item, visit)]),
	);
}

/** Replaces links to entries with their paths. The text of links without a path stays, but is no link anymore. */
export async function resolveEntryLinks<TValue>(
	value: TValue,
	getPath: (collection: string, id: string) => Promise<string | undefined>,
): Promise<TValue> {
	const paths = new Map<string, Promise<string | undefined>>();

	mapLinks(value, (mark) => {
		const href = mark.attrs?.href as string;
		const link = parseEntryLink(href);

		if (link != null && !paths.has(href)) {
			paths.set(
				href,
				getPath(link.collection, link.id).then((path) => {
					return path != null && link.hash != null ? `${path}#${link.hash}` : path;
				}),
			);
		}

		return mark;
	});

	if (paths.size === 0) {
		return value;
	}

	const resolved = new Map(
		await Promise.all(
			[...paths].map(async ([href, path]): Promise<[string, string | undefined]> => [
				href,
				await path,
			]),
		),
	);

	return mapLinks(value, (mark) => {
		const href = mark.attrs?.href as string;

		if (!resolved.has(href)) {
			return mark;
		}

		const path = resolved.get(href);

		return path != null ? { ...mark, attrs: { ...mark.attrs, href: path } } : undefined;
	}) as TValue;
}
