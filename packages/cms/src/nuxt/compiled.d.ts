declare module "virtual:acdh-cms/site-styles" {
	/** The files with the global styles of the site. Not known in development. */
	export const siteStyles: ReadonlyArray<string> | undefined;
}

/** Compiled from a vue component, see `scripts/build-vue.ts`. */
declare module "*/custom-page-layout.js" {
	const component: unknown;

	export default component;
}

declare module "*/block-field.js" {
	const component: unknown;

	export default component;
}

declare module "*/block-fields.js" {
	const component: unknown;

	export default component;
}
