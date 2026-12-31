import type { Path } from "../editor/public.ts";
import BlockFieldComponent from "./admin/editor/block-field.js";
import BlockFieldsComponent from "./admin/editor/block-fields.js";

/** For editors of custom blocks, and sections, in the admin ui, see the option `admin.blockEditors` of the module. */

export {
	type BlockEditorComponents,
	type BlockEditors,
	type BlockFormRefs,
	useBlockForm,
} from "./block-form.ts";

/**
 * The default control for one field, with its label, and issues. Some controls have state of their own, e.g. for rich
 * text, so set a `key` when the same place shows another item of an array.
 */
export const BlockField: new () => {
	$props: {
		/** In the value of the block, e.g. `["image"]`, or `["items", 0]` for an item of an array, with all of its fields. */
		path: Path;
	};
} = BlockFieldComponent as never;

/** The default form, with all fields of the block. */
export const BlockFields: new () => { $props: Record<never, never> } =
	BlockFieldsComponent as never;
