import type { APIRoute } from "astro";

import { collectionRoutes } from "./collection-routes.ts";

/** Deletes the published entry, and its draft. */
export const DELETE: APIRoute = collectionRoutes.remove;
