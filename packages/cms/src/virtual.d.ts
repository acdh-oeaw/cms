/** Provided by the astro integration, see `integration.ts`. Not published: the integration injects types for apps. */

declare module "virtual:acdh-cms/config" {
	/** The app's config module, which is imported by both the server and the admin ui. */
	export const config: import("./schema/config.ts").Config;
}

declare module "virtual:acdh-cms/server" {
	/** The app's server module. */
	export const cms: import("./cms.ts").Cms;
}

declare module "virtual:acdh-cms/options" {
	export const brand: import("./integration.ts").Brand;
	export const navigation: ReadonlyArray<import("./integration.ts").NavigationLink>;
}

declare module "virtual:acdh-cms/styles" {}

declare module "*.css" {}

declare namespace App {
	interface Locals {
		content: import("./reader.ts").Reader<import("./schema/config.ts").Config>;
		session?: import("./auth/sessions.ts").Session;
		preview?: import("./middleware.ts").Preview;
	}
}

/** Whether this runs in `astro dev`. Defined by the integration, and undefined without it. */
declare const __ACDH_CMS_DEV__: boolean | undefined;
