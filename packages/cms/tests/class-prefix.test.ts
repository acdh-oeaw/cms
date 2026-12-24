import { expect, test } from "bun:test";
import { readFile, readdir } from "node:fs/promises";
import * as path from "node:path";

import { tv, twMerge } from "../src/admin/components/ui/class-names.ts";

const src = path.join(import.meta.dirname, "../src");

/** Not a class of tailwind, but looked for by its typography plugin. */
const allowed = new Set(["not-prose"]);

/** Without the prefix, a class has no styles, and there is no error. */
test("all classes of the admin ui are prefixed", async () => {
	const files = (await readdir(src, { recursive: true })).filter((file) =>
		/\.(astro|tsx)$/.test(file),
	);

	const unprefixed = await Promise.all(
		files.map(async (file) => {
			const source = await readFile(path.join(src, file), "utf-8");

			return [...source.matchAll(/\b(?:class|className)="([^"]*)"/g)]
				.flatMap(([, value]) => value!.split(/\s+/))
				.filter((name) => name !== "" && !name.startsWith("cms:") && !allowed.has(name))
				.map((name) => `${file}: ${name}`);
		}),
	);

	expect(unprefixed.flat()).toEqual([]);
});

test("merges conflicting prefixed classes, and keeps classes of the app", () => {
	expect(twMerge("cms:p-4 cms:md:p-6", "cms:p-8")).toBe("cms:md:p-6 cms:p-8");
	expect(twMerge("cms:p-4", "p-8")).toBe("cms:p-4 p-8");
	expect(tv({ base: "cms:p-4 cms:text-fg" })({ className: "cms:p-8" })).toBe("cms:text-fg cms:p-8");
});
