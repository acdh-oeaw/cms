/**
 * Compiles typescript to javascript and type declarations, file by file, copies `.astro` components, which are published
 * as source, compiles vue components to javascript, and the stylesheet of the admin ui, so that apps need no tailwind setup.
 */

import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import * as path from "node:path";

import { $ } from "bun";

import { buildVueComponents } from "./build-vue.ts";

const root = path.join(import.meta.dirname, "..");
const src = path.join(root, "src");
const dist = path.join(root, "dist");

await rm(dist, { force: true, recursive: true });

async function copyComponents(): Promise<void> {
	const files = (await readdir(src, { recursive: true })).filter((file) => file.endsWith(".astro"));

	await Promise.all(
		files.map(async (file) => {
			const source = await readFile(path.join(src, file), "utf-8");
			const target = path.join(dist, file);

			await mkdir(path.dirname(target), { recursive: true });
			/** Like typescript's `rewriteRelativeImportExtensions`. */
			await writeFile(target, source.replaceAll(/(?<=from "\.[^"]*)\.tsx?(?=";)/g, ".js"));
		}),
	);
}

/** Published as source, for apps which use tailwind on admin pages of their own. */
async function copyTheme(): Promise<void> {
	const target = path.join(dist, "admin/styles");

	await mkdir(target, { recursive: true });
	await copyFile(path.join(src, "admin/styles/theme.css"), path.join(target, "theme.css"));
}

await Promise.all([
	$`bun run --bun tsc --project tsconfig.build.json`.cwd(root),
	$`bun run --bun tailwindcss --input src/admin/styles/admin.css --output dist/admin/styles/admin.css --minify`
		.cwd(root)
		.quiet(),
	copyComponents(),
	copyTheme(),
	buildVueComponents(path.join(src, "nuxt/admin"), path.join(dist, "nuxt/admin")),
]);
