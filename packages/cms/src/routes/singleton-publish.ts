import type { APIRoute } from "astro";

import { singletonRoutes } from "./singleton-routes.ts";

export const POST: APIRoute = singletonRoutes.publish;
