import type { HeadingLevel, RichTextNode } from "./rich-text.ts";

/** For a table of contents. */
export interface RichTextHeading {
	/** Unique across the value which was passed to `addHeadingIds()`. */
	id: string;
	level: HeadingLevel;
	text: string;
	/** The headings of lower levels which follow, until the next one of the same, or a higher level. */
	children: Array<RichTextHeading>;
}

function getText(node: RichTextNode): string {
	if ("text" in node) {
		return node.text;
	}

	return node.type === "hardBreak" ? " " : (node.content ?? []).map(getText).join("");
}

/** The same as on github, and by `rehype-slug`, so that links to headings of e.g. migrated markdown files still work. */
function createId(text: string): string {
	return text
		.toLowerCase()
		.replaceAll(/[^\p{Alphabetic}\p{Mark}\p{Decimal_Number}\p{Connector_Punctuation} -]/gu, "")
		.replaceAll(" ", "-");
}

/**
 * Adds ids to the headings of rich text, which `RichText` renders, and returns the headings for a table of contents,
 * nested by their level. Ids are created from the text of a heading, so they change with it.
 *
 * Takes the value of a rich text field, or anything which contains some, e.g. all sections of a page, whose ids are then
 * unique across the page. Includes rich text in custom blocks. Headings without text have no id.
 */
export function addHeadingIds<TValue>(value: TValue): {
	value: TValue;
	headings: Array<RichTextHeading>;
} {
	const headings: Array<RichTextHeading> = [];
	/** The last heading, and those it is nested in. */
	let parents: Array<RichTextHeading> = [];
	/** By id, how often it was needed again. */
	const ids = new Map<string, number>();

	function createUniqueId(text: string): string {
		/** Without letters, or digits, e.g. "…". */
		const base = createId(text) || "section";
		let id = base;

		while (ids.has(id)) {
			const count = ids.get(base)! + 1;
			ids.set(base, count);
			id = `${base}-${String(count)}`;
		}

		ids.set(id, 0);

		return id;
	}

	function visit(value: unknown): unknown {
		if (Array.isArray(value)) {
			return value.map(visit);
		}

		if (typeof value !== "object" || value == null) {
			return value;
		}

		/** Only rich text nodes have `attrs`: sections of a `blocks` field have `data`. */
		if ("type" in value && value.type === "heading" && "attrs" in value) {
			const attrs = value.attrs as { level: HeadingLevel };
			const text = getText(value as RichTextNode).trim();

			if (text === "") {
				return value;
			}

			const { level } = attrs;
			const heading: RichTextHeading = { id: createUniqueId(text), level, text, children: [] };

			parents = parents.filter((parent) => parent.level < level);
			(parents.at(-1)?.children ?? headings).push(heading);
			parents.push(heading);

			return { ...value, attrs: { ...attrs, id: heading.id } };
		}

		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item)]));
	}

	return { value: visit(value) as TValue, headings };
}
