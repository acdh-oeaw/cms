/** Provided by the module for nuxt, see `module.ts`, and the build of the package. */

declare module "virtual:acdh-cms/config" {
	/** The app's config module, which is imported by both the server and the admin ui. */
	export const config: import("../../schema/config.ts").Config;
}

declare module "virtual:acdh-cms/block-editors" {
	/** The app's components for custom blocks, see the option `admin.blockEditors`. */
	export const blockEditors: import("../block-form.ts").BlockEditors;
}

declare module "virtual:acdh-cms/styles" {
	/** The content of the stylesheets of the app, see the option `admin.styles`. */
	export const styles: ReadonlyArray<string>;
}

declare module "*.css?raw" {
	const styles: string;

	export default styles;
}
