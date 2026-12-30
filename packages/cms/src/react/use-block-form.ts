import { createContext, use } from "react";

import type { BlockForm } from "../editor/block-form.ts";

/** Provided around the form of each custom block. */
export const BlockFormContext = createContext<BlockForm | undefined>(undefined);

/**
 * The form of the custom block around the component, see `BlockForm`. Pass the type of the block, which is not checked:
 * `useBlockForm<typeof callout>()`.
 */
export function useBlockForm<
	TBlock extends BlockForm["block"] = BlockForm["block"],
>(): BlockForm<TBlock> {
	const form = use(BlockFormContext);

	if (form == null) {
		throw new Error("`useBlockForm()` only works in the editor of a custom block.");
	}

	return form as unknown as BlockForm<TBlock>;
}
