/** Provided by the astro integration, see `integration.ts`. Not published: the integration injects types for apps. */

declare module "virtual:acdh-cms/config" {
	/** The app's config module, which is imported by both the server and the admin ui. */
	export const config: import("../schema/config.ts").Config;
}

declare module "virtual:acdh-cms/block-editors" {
	/** The app's components for custom blocks, see the `blockEditors` option. */
	export const blockEditors: import("../admin/components/block-editor.tsx").BlockEditors;
}

declare module "virtual:acdh-cms/server" {
	/** The app's server module. */
	export const cms: import("../cms.ts").Cms;
}

declare module "virtual:acdh-cms/options" {
	export const brand: import("../admin/shared/options.ts").Brand;
	export const navigation: ReadonlyArray<import("../admin/shared/options.ts").NavigationLink>;
}

declare module "virtual:acdh-cms/head" {
	/** The app's component for the `<head>` of admin pages, see the `head` option. */
	export const Head: ((props: Record<string, never>) => any) | undefined;
}

declare module "virtual:acdh-cms/styles" {}

declare module "*.css" {}

declare namespace App {
	interface Locals {
		content: import("../reader.ts").Reader<import("../schema/config.ts").Config>;
		session?: import("../auth/sessions.ts").Session;
		preview?: import("./middleware.ts").Preview;
	}
}
