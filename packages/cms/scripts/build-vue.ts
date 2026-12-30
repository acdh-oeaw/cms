/**
 * Compiles vue components to javascript, and collects their styles in `components.css`. So apps do not need to compile, or
 * type-check them, and can add the styles to the pages of the admin ui only.
 */

import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import * as path from "node:path";

import { compileScript, compileStyle, parse } from "vue/compiler-sfc";

const transpiler = new Bun.Transpiler({ loader: "ts", target: "browser" });

/** Removes types, and refers to the compiled modules. */
function toJavaScript(source: string): string {
	return transpiler
		.transformSync(source)
		.replaceAll(/(?<=(?:from |import\(|import )"\.[^"]*)\.(?:ts|vue)(?="\)?)/g, ".js");
}

interface CompiledComponent {
	code: string;
	styles: Array<string>;
}

export function compileComponent(
	source: string,
	filename: string,
	root: string,
): CompiledComponent {
	const { descriptor, errors } = parse(source, { filename });

	if (errors.length > 0) {
		throw new Error(`Could not parse ${filename}.`, { cause: errors[0] });
	}

	const id = `data-v-${Bun.hash.crc32(path.relative(root, filename)).toString(16)}`;
	const isScoped = descriptor.styles.some((style) => style.scoped);

	const { content } = compileScript(descriptor, {
		id,
		genDefaultAs: "component",
		/** Works for server rendering too: vue renders the elements to html then. */
		inlineTemplate: true,
		/** To read the types of props, which are imported from other modules. */
		fs: { fileExists: existsSync, readFile: (file) => readFileSync(file, "utf-8") },
		isProd: true,
	});

	const code = toJavaScript(
		`${content}\n${isScoped ? `component.__scopeId = ${JSON.stringify(id)};\n` : ""}export default component;\n`,
	);

	/** Only components which are imported, or the component itself, can be used, since apps may disable auto-imports. */
	const unresolved = /resolve(?:Component|Directive)\("(?<name>[^"]+)"\)/.exec(code);

	if (unresolved != null) {
		throw new Error(`"${unresolved.groups!.name!}" is not imported in ${filename}.`);
	}

	const styles = descriptor.styles.map((style) => {
		const result = compileStyle({
			filename,
			id,
			isProd: true,
			scoped: style.scoped,
			source: style.content,
		});

		if (result.errors.length > 0) {
			throw new Error(`Could not compile the styles in ${filename}.`, { cause: result.errors[0] });
		}

		return result.code.trim();
	});

	return { code, styles };
}

export async function buildVueComponents(src: string, dist: string): Promise<void> {
	const files = (await readdir(src, { recursive: true })).toSorted();

	const styles = await Promise.all(
		files.map(async (file) => {
			const source = path.join(src, file);
			const target = path.join(dist, file);

			await mkdir(path.dirname(target), { recursive: true });

			if (file.endsWith(".vue")) {
				const { code, styles } = compileComponent(await readFile(source, "utf-8"), source, src);
				await writeFile(target.replace(/\.vue$/, ".js"), code);

				return styles;
			}

			if (file.endsWith(".css")) {
				await copyFile(source, target);
			} else if (file.endsWith(".ts") && !file.endsWith(".d.ts")) {
				await writeFile(
					target.replace(/\.ts$/, ".js"),
					toJavaScript(await readFile(source, "utf-8")),
				);
			}

			return [];
		}),
	);

	await writeFile(path.join(dist, "components.css"), `${styles.flat().join("\n")}\n`);
}
