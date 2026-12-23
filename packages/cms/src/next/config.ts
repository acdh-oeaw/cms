import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/**
 * Wraps the next.js config: requires cache components, which cache content by tags, and tells the cms whether it runs in
 * `next dev` - without this, sign-in for local development is refused.
 */
export function withCms(config: NextConfig = {}): (phase: string) => NextConfig {
	return function createConfig(phase) {
		return {
			...config,
			cacheComponents: true,
			compiler: {
				...config.compiler,
				define: {
					...config.compiler?.define,
					__ACDH_CMS_DEV__: phase === PHASE_DEVELOPMENT_SERVER,
				},
			},
		};
	};
}
