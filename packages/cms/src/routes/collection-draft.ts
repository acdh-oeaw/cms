import type { APIRoute } from "astro";

import { collectionRoutes } from "./collection-routes.ts";

export const PUT: APIRoute = collectionRoutes.saveDraft;

export const DELETE: APIRoute = collectionRoutes.discardDraft;
