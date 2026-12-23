import type { ReactNode } from "react";
import {
	TextField as TextFieldPrimitive,
	type TextFieldProps,
} from "react-aria-components/TextField";

import { fieldStyles } from "./field.tsx";
import { cx } from "./primitive.ts";

export function TextField({ className, ...props }: TextFieldProps): ReactNode {
	return (
		<TextFieldPrimitive data-slot="control" className={cx(fieldStyles(), className)} {...props} />
	);
}
