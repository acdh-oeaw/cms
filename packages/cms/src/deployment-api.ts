import type { Cms } from "./cms.ts";
import type { DeploymentStatus } from "./deployments/types.ts";
import { getLogger } from "./logger.ts";
import type { RequestContext } from "./request.ts";
import type { Revision } from "./storage/types.ts";

/** Whether the site shows what was published with `revision`. */
export async function getDeploymentStatus(
	cms: Cms,
	context: RequestContext,
	{ revision }: { revision: Revision },
): Promise<Response> {
	if (cms.deployments == null) {
		return new Response(null, { status: 404 });
	}

	let status: DeploymentStatus | undefined;

	try {
		status = await cms.deployments.getStatus(revision);
	} catch (error) {
		/** Only a hint, which the editor leaves out if nothing is known. */
		getLogger(cms, context).warn("Reading the status of a deployment failed.", error);
	}

	return Response.json({ status });
}
