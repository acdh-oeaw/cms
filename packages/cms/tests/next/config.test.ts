import { expect, test } from "bun:test";

import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";

import { withCms } from "../../src/next/config.ts";

const config = { poweredByHeader: false, compiler: { define: { A: "a" } } };

function getExpected(isDevelopment: boolean) {
	return {
		poweredByHeader: false,
		cacheComponents: true,
		compiler: { define: { A: "a", __ACDH_CMS_DEV__: isDevelopment } },
	};
}

test("wraps a config", () => {
	expect(withCms(config)(PHASE_DEVELOPMENT_SERVER)).toEqual(getExpected(true));
	expect(withCms(config)(PHASE_PRODUCTION_BUILD)).toEqual(getExpected(false));
	expect(withCms()(PHASE_PRODUCTION_BUILD)).toMatchObject({ cacheComponents: true });
});

test("wraps a function which returns a config, or a promise", async () => {
	const context = { defaultConfig: {} };
	const phases: Array<unknown> = [];

	const wrapped = withCms((phase, { defaultConfig }) => {
		phases.push(phase, defaultConfig);

		return config;
	});

	expect(await wrapped(PHASE_DEVELOPMENT_SERVER, context)).toEqual(getExpected(true));
	expect(phases).toEqual([PHASE_DEVELOPMENT_SERVER, context.defaultConfig]);
	expect(await withCms(() => Promise.resolve(config))(PHASE_PRODUCTION_BUILD, context)).toEqual(
		getExpected(false),
	);
});

test("does not call getters in `define`", () => {
	let calls = 0;

	const wrapped = withCms({
		compiler: {
			define: {
				get A() {
					calls += 1;

					return "a";
				},
			},
		},
	})(PHASE_PRODUCTION_BUILD);

	expect(calls).toBe(0);
	expect(wrapped.compiler?.define?.A).toBe("a");
	expect(calls).toBe(1);
});

test("sets whether it runs in development, also when the config defines it", () => {
	const wrapped = withCms({ compiler: { define: { __ACDH_CMS_DEV__: true } } });

	expect(wrapped(PHASE_PRODUCTION_BUILD).compiler?.define).toEqual({ __ACDH_CMS_DEV__: false });
});
