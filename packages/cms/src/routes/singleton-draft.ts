import type { APIRoute } from "astro";

import { singletonRoutes } from "./singleton-routes.ts";

export const PUT: APIRoute = singletonRoutes.saveDraft;

export const DELETE: APIRoute = singletonRoutes.discardDraft;
