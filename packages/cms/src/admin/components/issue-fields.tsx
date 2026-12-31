import type { ReactNode } from "react";

import type { IssueField } from "../../editor/issue-fields.ts";
import type { Locales } from "../../schema/config.ts";
import { getIssueFieldLabel } from "../shared/messages.ts";

/** The fields which are left to do. Selecting one leads to it. */
export function IssueFields(props: {
	fields: ReadonlyArray<IssueField>;
	locale: string | undefined;
	locales: Locales;
	onSelect: (field: IssueField) => void;
}): ReactNode {
	const { fields, locale, locales, onSelect } = props;

	return (
		<ul className="cms:mbs-1 cms:flex cms:flex-wrap cms:gap-x-4 cms:gap-y-1">
			{fields.map((field) => {
				const label = getIssueFieldLabel(field, locale, locales);

				return (
					<li key={`${field.path}:${label}`}>
						<button
							type="button"
							className="cms:cursor-pointer cms:rounded-sm cms:text-start cms:font-medium cms:underline cms:underline-offset-4 cms:outline-offset-2 cms:outline-current cms:focus-visible:outline-2"
							onClick={() => {
								onSelect(field);
							}}
						>
							{label}
						</button>
					</li>
				);
			})}
		</ul>
	);
}
