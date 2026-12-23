import type { PageResult } from "../admin/pages.ts";
import { redirect } from "../request.ts";

export function toResponse(result: Exclude<PageResult<never>, { type: "ok" }>): Response {
	return result.type === "redirect"
		? redirect(result.location)
		: new Response(null, { status: 404 });
}
