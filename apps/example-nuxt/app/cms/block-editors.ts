import type { BlockEditors } from "@acdh-oeaw/cms/nuxt/block-editor";

import ButtonPreview from "./button-preview.vue";
import CalloutEditor from "./callout-editor.vue";
import CalloutPreview from "./callout-preview.vue";

/** Components for custom blocks in the admin ui, see `nuxt.config.ts`. */
export const blockEditors: BlockEditors = {
	button: { preview: ButtonPreview },
	callout: { form: CalloutEditor, preview: CalloutPreview },
};
