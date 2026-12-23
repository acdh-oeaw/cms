import type { ReactNode } from "react";

import { Card } from "./ui/card.tsx";

export interface StatsTableProps {
	/** The id of the heading which names the table. */
	labelledBy: string;
	/** The first column holds the row headers, the others numbers. */
	columns: ReadonlyArray<string>;
	rows: ReadonlyArray<ReadonlyArray<string>>;
	/** E.g. totals. */
	footer?: ReadonlyArray<string>;
}

/** Row headers are aligned to the start, numbers to the end, so that their digits line up. */
function getCellClass(index: number): string {
	return index === 0 ? "px-4 py-2 text-start" : "px-4 py-2 text-end tabular-nums";
}

/* Rows and columns have no ids, and are never reordered. */
/* oxlint-disable react/no-array-index-key */

export function StatsTable(props: StatsTableProps): ReactNode {
	const { labelledBy, columns, rows, footer } = props;

	return (
		<Card className="gap-0 overflow-hidden py-0">
			<table aria-labelledby={labelledBy} className="w-full text-sm/6">
				<thead className="border-b border-border bg-muted/50 text-muted-fg">
					<tr>
						{columns.map((column, index) => (
							<th key={index} scope="col" className={`${getCellClass(index)} font-medium`}>
								{column}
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
