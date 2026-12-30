import { type RouteMiddleware, defineNuxtRouteMiddleware, navigateTo } from "nuxt/app";

/** Links from the site to the admin ui load the page anew, since the styles of both must not mix. */
const adminMiddleware: RouteMiddleware = defineNuxtRouteMiddleware((to, from) => {
	if (typeof window !== "undefined" && to.path !== from.path) {
		return navigateTo(to.fullPath, { external: true });
	}

	return undefined;
});

export default adminMiddleware;
