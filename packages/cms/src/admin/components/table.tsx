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
			? "cms:px-4 cms:py-2 cms:text-end cms:tabular-nums"
			: "cms:px-4 cms:py-2 cms:text-start";
	}

	return (
		<Card className="cms:gap-0 cms:overflow-x-auto cms:py-0">
			<table aria-labelledby={labelledBy} className="cms:w-full cms:text-sm/6">
				<thead className="cms:border-b cms:border-border cms:bg-muted/50 cms:text-muted-fg">
					<tr>
						{columns.map((column, index) => (
							<th key={index} scope="col" className={`${getCellClass(index)} cms:font-medium`}>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="cms:divide-y cms:divide-border">
					{rows.map((row, rowIndex) => (
						<tr key={rowIndex}>
							{row.map((cell, index) =>
								index === 0 ? (
									<th
										key={index}
										scope="row"
										className={`${getCellClass(index)} cms:font-normal cms:text-fg`}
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
					<tfoot className="cms:border-t cms:border-border cms:font-medium cms:text-fg">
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
