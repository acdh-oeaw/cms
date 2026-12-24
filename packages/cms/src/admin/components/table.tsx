import type { ReactNode } from "react";

import { Card } from "./ui/card.tsx";

export interface TableColumn {
	label: string;
	/** `end` for numbers, so that their digits line up. */
	align?: "end" | "start";
}

export interface TableProps {
	/** The id of the heading which names the table. */
	labelledBy: string;
	/** The first column holds the row headers. */
	columns: ReadonlyArray<TableColumn>;
	/** Text, or e.g. links and badges. */
	rows: ReadonlyArray<ReadonlyArray<ReactNode>>;
	/** E.g. totals. */
	footer?: ReadonlyArray<ReactNode>;
}

/* Rows and columns have no ids, and are never reordered. */
/* oxlint-disable react/no-array-index-key */

export function Table(props: TableProps): ReactNode {
	const { labelledBy, columns, rows, footer } = props;

	function getCellClass(index: number): string {
		return columns[index]?.align === "end"
			? "px-4 py-2 text-end tabular-nums"
			: "px-4 py-2 text-start";
	}

	return (
		<Card className="gap-0 overflow-x-auto py-0">
			<table aria-labelledby={labelledBy} className="w-full text-sm/6">
				<thead className="border-b border-border bg-muted/50 text-muted-fg">
					<tr>
						{columns.map((column, index) => (
							<th key={index} scope="col" className={`${getCellClass(index)} font-medium`}>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{rows.map((row, rowIndex) => (
						<tr key={rowIndex}>
							{row.map((cell, index) =>
								index === 0 ? (
									<th
										key={index}
										scope="row"
										className={`${getCellClass(index)} font-normal text-fg`}
									>
										{cell}
									</th>
								) : (
									<td key={index} className={getCellClass(index)}>
										{cell}
									</td>
								),
							)}
						</tr>
					))}
				</tbody>
				{footer != null && (
					<tfoot className="border-t border-border font-medium text-fg">
						<tr>
							{footer.map((cell, index) =>
								index === 0 ? (
									<th key={index} scope="row" className={getCellClass(index)}>
										{cell}
									</th>
								) : (
									<td key={index} className={getCellClass(index)}>
										{cell}
									</td>
								),
							)}
						</tr>
					</tfoot>
				)}
			</table>
		</Card>
	);
}
