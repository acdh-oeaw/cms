import { expect, test } from "bun:test";
import * as path from "node:path";

import packageJson from "../package.json" with { type: "json" };

const root = path.join(import.meta.dir, "..");

/** What renders something, or connects to a framework. Everything else must work without any. */
const uiEntryPoints =
	/^\.\/(?:astro|next|nuxt\/(?:admin-layout|block-editor|rich-text)|react|components|admin\/(?:components|views|.*\.css))(?:\/|$)|\.css$|package\.json$/;

const uiPackages =
	/^(?:react(?:$|-|\/)|@tiptap\/react|lucide-react|tailwind-|vue(?:$|\/)|next(?:$|\/)|astro(?:$|\/))/;

const importPattern = /^(?:import|export|\} from)\b[^;]*?from "([^"]+)"|^import "([^"]+)"/gm;

/** Everything a module imports, directly or not, including types, with the chain of modules which leads to it. */
async function getImports(entryPoint: string): Promise<Map<string, string>> {
	const imports = new Map<string, string>();
	const queue = [{ file: entryPoint, chain: path.relative(root, entryPoint) }];
	const visited = new Set<string>();

	for (const { file, chain } of queue) {
		if (visited.has(file)) {
			continue;
		}

		visited.add(file);

		// oxlint-disable-next-line no-await-in-loop
		for (const match of (await Bun.file(file).text()).matchAll(importPattern)) {
			const name = match[1] ?? match[2]!;

			if (name.startsWith(".")) {
				const target = path.join(path.dirname(file), name);

				queue.push({ file: target, chain: `${chain} > ${path.relative(root, target)}` });
			} else {
				imports.set(name, `${chain} > ${name}`);
			}
		}
	}

	return imports;
}

const entryPoints = Object.entries(packageJson.exports).flatMap(([name, target]) => {
	return typeof target === "string" || uiEntryPoints.test(name)
		? []
		: [{ name, file: target.default.replace("./dist/", "src/").replace(/\.js$/, ".ts") }];
});

test("covers the core, the schema, the pages, and the editor", () => {
	const names = entryPoints.map(({ name }) => name);

	expect(names).toContain(".");
	expect(names).toContain("./schema");
	expect(names).toContain("./admin/pages");
	expect(names).toContain("./admin/entry-list");
	expect(names).toContain("./admin/messages");
	expect(names).toContain("./editor");
});

test.each(entryPoints)("$name does not depend on a ui framework", async ({ file }) => {
	const imports = await getImports(path.join(root, file));

	expect([...imports].filter(([name]) => uiPackages.test(name)).map(([, chain]) => chain)).toEqual(
		[],
	);
});

test("finds imports of imported modules", async () => {
	const imports = await getImports(path.join(root, "src/react/public.ts"));

	expect(imports.has("react")).toBe(true);
	expect(imports.has("valibot")).toBe(true);
});
