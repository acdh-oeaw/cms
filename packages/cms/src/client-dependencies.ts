import { readFile, readdir } from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const packageName = "@acdh-oeaw/cms";

/**
 * What the admin ui imports in the browser, i.e. modules in the directories, which are relative to this one. Vite does not
 * scan excluded packages for dependencies, and would otherwise discover them one by one while the admin ui is used - and
 * reload the page, with unsaved changes, every time.
 */
export async function getClientDependencies(
	directories: ReadonlyArray<string>,
): Promise<Array<string>> {
	const files = await Promise.all(
		directories.map(async (name) => {
			const directory = fileURLToPath(new URL(name, import.meta.url));

			return (await readdir(directory, { recursive: true }))
				.filter((file) => file.endsWith(".js"))
				.map((file) => path.join(directory, file));
		}),
	);
	const sources = await Promise.all(files.flat().map((file) => readFile(file, "utf-8")));

	const names = sources.flatMap((source) =>
		Array.from(
			source.matchAll(/^(?:import|\} from) .*?"(?<name>[^".][^"?]*)";$/gm),
			(match) => match.groups!.name!,
		),
	);

	/** The integrations for react, and nuxt, take care of these themselves. */
	return [...new Set([...names, "valibot"])]
		.filter(
			(name) => !name.startsWith("virtual:") && !/^(?:nuxt|react|react-dom|vue)(?:\/|$)/.test(name),
		)
		.map((name) => `${packageName} > ${name}`);
}
