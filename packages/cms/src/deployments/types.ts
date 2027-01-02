import type { Revision } from "../storage/types.ts";

/** `failed` if the site still shows what was published before. */
export type DeploymentStatus = "failed" | "pending" | "ready";

/** For sites which only show published content after they were built, and deployed, again. */
export interface Deployments {
	/** Whether the site includes the published `revision`, or a later one. `undefined` if nothing is known about it. */
	getStatus: (revision: Revision) => Promise<DeploymentStatus | undefined>;
}
