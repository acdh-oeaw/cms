import type { VNodeChild } from "vue";

import CustomPageLayout from "./admin/custom-page-layout.js";

interface AdminLayoutComponent {
	new (): {
		$props: { title: string };
		$slots: { default?: () => VNodeChild };
	};
}

/**
 * The title, navigation, and styles of the admin ui, for pages of the app itself below `/admin`. Needs the option `admin`
 * of the module.
 */
export const AdminLayout: AdminLayoutComponent = CustomPageLayout as AdminLayoutComponent;
