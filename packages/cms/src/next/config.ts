import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

type ConfigFunction = (
	phase: string,
	context: { defaultConfig: NextConfig },
) => NextConfig | Promise<NextConfig>;

function addCmsConfig(config: NextConfig, phase: string): NextConfig {
	return {
		...config,
		cacheComponents: true,
		compiler: {
			...config.compiler,
			/** Copies getters without calling them, because next.js only reads the values when it bundles. */
			define: Object.defineProperties(
				{},
				{
					...Object.getOwnPropertyDescriptors(config.compiler?.define ?? {}),
					__ACDH_CMS_DEV__: { value: phase === PHASE_DEVELOPMENT_SERVER, enumerable: true },
				},
			),
		},
	};
}

/**
 * Wraps the next.js config, or a function which returns it: requires cache components, which cache content by tags, and
 * tells the cms whether it runs in `next dev` - without this, sign-in for local development is refused.
 */
export function withCms(
	config: ConfigFunction,
): (phase: string, context: { defaultConfig: NextConfig }) => Promise<NextConfig>;
export function withCms(config?: NextConfig): (phase: string) => NextConfig;
export function withCms(config: ConfigFunction | NextConfig = {}): ConfigFunction {
	return typeof config === "function"
		? async (phase, context) => addCmsConfig(await config(phase, context), phase)
		: (phase) => addCmsConfig(config, phase);
}
