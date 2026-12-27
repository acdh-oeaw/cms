import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";

const blockTags = new Set(
	"ADDRESS ARTICLE ASIDE BLOCKQUOTE CAPTION DD DIV DL DT FIGCAPTION FIGURE FOOTER H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION TABLE TBODY TD TFOOT TH THEAD TR UL".split(
		" ",
	),
);

/** Replaces everything in a cell with paragraphs, e.g. one for every item of a list. */
function flattenCell(cell: HTMLTableCellElement): void {
	const paragraphs: Array<HTMLElement> = [];
	let current: HTMLElement | undefined;

	function visit(node: Node): void {
		if (blockTags.has(node.nodeName)) {
			current = undefined;
			[...node.childNodes].forEach(visit);
			current = undefined;
			return;
		}

		if (current == null) {
			if (node.nodeType !== 1 && (node.textContent ?? "").trim() === "") {
				return;
			}

			current = cell.ownerDocument.createElement("p");
			paragraphs.push(current);
		}

		current.append(node);
	}

	[...cell.childNodes].forEach(visit);
	cell.replaceChildren(...paragraphs);
}

/** Splits merged cells: the text stays in the first one, and the others are empty. */
function splitCells(table: HTMLTableElement): void {
	const rows = [...table.rows];
	/** Columns which are taken by a cell of a row above, for how many more rows. */
	const taken: Array<number> = [];

	for (const row of rows) {
		let column = 0;

		const fillTaken = (before: Element | null): void => {
			while ((taken[column] ?? 0) > 0) {
				taken[column]! -= 1;
				row.insertBefore(row.ownerDocument.createElement("td"), before);
				column += 1;
			}
		};

		for (const cell of [...row.cells]) {
			fillTaken(cell);

			const { colSpan, rowSpan } = cell;
			cell.removeAttribute("colspan");
			cell.removeAttribute("rowspan");

			for (let index = 0; index < colSpan; index += 1) {
				if (index > 0) {
					cell.parentNode!.insertBefore(
						row.ownerDocument.createElement(cell.localName),
						row.cells[column] ?? null,
					);
				}

				taken[column] = rowSpan - 1;
				column += 1;
			}
		}

		fillTaken(null);
	}
}

export function normalizePastedTables(html: string): string {
	if (!/<table/i.test(html)) {
		return html;
	}

	const { body } = new DOMParser().parseFromString(html, "text/html");

	/** Tables in cells become part of the text of the cell. */
	for (const table of body.querySelectorAll<HTMLTableElement>("table:not(table table)")) {
		for (const row of table.rows) {
			for (const cell of row.cells) {
				flattenCell(cell);
			}
		}

		splitCells(table);
	}

	return body.innerHTML;
}

/**
 * Cells only have paragraphs, and are not merged. Prosemirror would otherwise drop pasted tables with e.g. lists, and move
 * text to other columns.
 */
export const PastedTables = Extension.create({
	name: "pastedTables",

	addProseMirrorPlugins() {
		return [new Plugin({ props: { transformPastedHTML: normalizePastedTables } })];
	},
});
