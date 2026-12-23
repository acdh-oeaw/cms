import type { APIRoute } from "astro";

import { collectionRoutes } from "./collection-routes.ts";

export const POST: APIRoute = collectionRoutes.publish;
