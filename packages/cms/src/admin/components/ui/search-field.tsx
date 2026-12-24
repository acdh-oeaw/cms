import { SearchIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import type { InputProps } from "react-aria-components/Input";
import {
	SearchField as SearchFieldPrimitive,
	type SearchFieldProps,
} from "react-aria-components/SearchField";
import { twJoin } from "tailwind-merge";

import { fieldStyles } from "./field.tsx";
import { Input, InputGroup } from "./input.tsx";
import { cx } from "./primitive.ts";

export function SearchField({ className, ...props }: SearchFieldProps): ReactNode {
	return (
		<SearchFieldPrimitive
			data-slot="control"
			aria-label={props["aria-label"] ?? "Search"}
			className={cx(fieldStyles({ className: "cms:group/search-field" }), className)}
			{...props}
		/>
	);
}

export function SearchInput(props: InputProps): ReactNode {
	return (
		<InputGroup className="cms:[--input-gutter-end:--spacing(8)]">
			<SearchIcon data-slot="icon" className="cms:in-disabled:opacity-50" />
			<Input {...props} />
			<Button
				className={twJoin(
					"cms:touch-target cms:grid cms:place-content-center cms:text-muted-fg cms:group-empty/search-field:invisible cms:hover:text-fg cms:pressed:text-fg",
					"cms:px-3 cms:py-2 cms:sm:px-2.5 cms:sm:py-1.5 cms:sm:text-sm/5",
				)}
			>
				<XIcon className="cms:block-5 cms:inline-5 cms:sm:block-4 cms:sm:inline-4" />
			</Button>
		</InputGroup>
	);
}
