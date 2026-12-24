import type { ReactNode } from "react";

import { Table } from "./table.tsx";

export interface StatsTableProps {
	/** The id of the heading which names the table. */
	labelledBy: string;
	/** The first column holds the row headers, the others numbers. */
	columns: ReadonlyArray<string>;
	rows: ReadonlyArray<ReadonlyArray<string>>;
	/** E.g. totals. */
	footer?: ReadonlyArray<string>;
}

/** A `Table` of numbers. */
export function StatsTable(props: StatsTableProps): ReactNode {
	const { columns, ...rest } = props;

	return (
		<Table
			{...rest}
			columns={columns.map((label, index) => {
				return { label, align: index === 0 ? "start" : "end" };
			})}
		/>
	);
}
