import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "astro";

const root = fileURLToPath(new URL("rich-text/", import.meta.url));

let directory: string;

beforeAll(async () => {
	directory = await mkdtemp(path.join(tmpdir(), "cms-rich-text-"));
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

/** With `true`, line breaks in the source of a component are rendered as a space. */
test.each(["jsx", true] as const)(
	"renders rich text without spaces within text, with `compressHTML: %p`",
	async (compressHTML) => {
		const outDir = path.join(directory, String(compressHTML));

		await build({
			root,
			srcDir: root,
			outDir,
			cacheDir: path.join(directory, "cache"),
			configFile: false,
			compressHTML,
			logLevel: "error",
		});

		const html = await readFile(path.join(outDir, "index.html"), "utf-8");

		expect(html).toContain(
			'<strong>A</strong>RIADNE, <a href="/a">the <strong>full</strong> text</a>.<br>B',
		);
		expect(html).toMatch(/<li>\s*C\s*<\/li>/);

		expect(html).toMatch(/<h2 id="d">\s*D\s*<\/h2>/);
		expect(html).toContain('<pre><code class="language-js">e(\n\t1,\n)</code></pre>');
		expect(html).toMatch(/<div id="d" data-level="2">\s*D\s*<\/div>/);
		expect(html).toContain('<pre data-language="js">e(\n\t1,\n)</pre>');
		expect(html).toContain('<a class="link" href="/a"><strong>F</strong></a>');
	},
);
