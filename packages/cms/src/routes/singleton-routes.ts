import { cms } from "virtual:acdh-cms/server";

import { createEntryRoutes } from "../api.ts";

export const singletonRoutes: ReturnType<typeof createEntryRoutes> = createEntryRoutes(
	cms,
	(params) => {
		return { kind: "singleton", singleton: params.singleton ?? "" };
	},
);
