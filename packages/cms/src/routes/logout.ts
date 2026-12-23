import type { APIRoute } from "astro";
import { cms } from "virtual:acdh-cms/server";

/** A `POST`, so that a link or an image elsewhere cannot sign users out. */
export const POST: APIRoute = (context) => {
	cms.getAuth().clearSession(context);

	return context.redirect("/admin/login");
};
