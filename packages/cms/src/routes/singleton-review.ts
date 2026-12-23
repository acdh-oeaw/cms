import type { APIRoute } from "astro";

import { singletonRoutes } from "./singleton-routes.ts";

export const POST: APIRoute = singletonRoutes.requestReview;

export const DELETE: APIRoute = singletonRoutes.withdrawReview;
