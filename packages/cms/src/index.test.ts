import { describe, expect, it } from "bun:test";

import { createCms } from "#/index.ts";

describe("createCms", () => {
	it("keeps the provided config", () => {
		const cms = createCms({ name: "test" });
		expect(cms.config.name).toBe("test");
	});
});
