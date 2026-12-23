import { cms } from "virtual:acdh-cms/server";

import { createEntryRoutes } from "../api.ts";

export const collectionRoutes: ReturnType<typeof createEntryRoutes> = createEntryRoutes(
	cms,
	(params) => {
		return { kind: "collection", collection: params.collection ?? "", id: params.id ?? "" };
	},
);
