import { createContext, use } from "react";

import { type BlockForm, expectBlock } from "../editor/block-form.ts";

/** Provided around the form of each custom block. */
export const BlockFormContext = createContext<BlockForm | undefined>(undefined);

/**
 * The form of the custom block, or section, around the component, see `BlockForm`. Pass the block from the config, which
 * its types come from, or nothing in components for any block.
 */
export function useBlockForm<TBlock extends BlockForm["block"] = BlockForm["block"]>(
	block?: TBlock,
): BlockForm<TBlock> {
	const form = use(BlockFormContext);

	if (form == null) {
		throw new Error("`useBlockForm()` only works in the editor of a custom block.");
	}

	return expectBlock(form, block);
}
