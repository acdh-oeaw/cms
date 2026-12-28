import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { getIssueMessage } from "./admin/shared/messages.ts";
import { type ContentIssue, checkContent } from "./check-content.ts";
import type { Config } from "./schema/config.ts";
import { createFilesystemStorage } from "./storage/filesystem.ts";

const help = `Usage: acdh-cms check-content [options]

Checks the content files in a directory against the config.

Options:
  --config <file>     the module which exports \`config\` (default: src/cms/config.ts)
  --root <directory>  the directory which has \`content/\` (default: the current one)
  --strict            also fail if there are only warnings
  --help              show this text
`;

function describeIssue(issue: ContentIssue, config: Config): string {
	switch (issue.type) {
		case "invalid": {
			const message = getIssueMessage(issue.reason);

			return issue.path !== "" ? `${issue.path}: ${message}` : message;
		}

		case "invalid-id": {
			return `The name of the directory is not a valid id. ${getIssueMessage(issue.reason)}`;
		}

		case "missing-entry": {
			const { label } = config.collections[issue.collection]!;

			return `${issue.path}: There is no entry "${issue.id}" in ${label}.`;
		}

		case "unknown-field": {
			return `${issue.path}: Not in the schema, and lost with the next edit.`;
		}

		case "unreadable": {
			return `Cannot be read. ${issue.message}`;
		}
	}
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
	return `${String(count)} ${count === 1 ? singular : plural}`;
}

async function loadConfig(file: string): Promise<Config> {
	const { config } = (await import(pathToFileURL(file).href)) as { config?: Config };

	if (config?.collections == null) {
		throw new Error(`${file} does not export a \`config\` created with \`defineConfig()\`.`);
	}

	return config;
}

/** Returns the exit code: 1 if there are problems with the content, 2 if it could not be checked. */
export async function run(
	args: ReadonlyArray<string>,
	write: (text: string) => void = (text) => {
		process.stdout.write(text);
	},
): Promise<0 | 1 | 2> {
	try {
		const { positionals, values } = parseArgs({
			args: [...args],
			allowPositionals: true,
			options: {
				config: { type: "string", default: "src/cms/config.ts" },
				help: { type: "boolean", default: false },
				root: { type: "string", default: "." },
				strict: { type: "boolean", default: false },
			},
		});

		if (values.help) {
			write(help);

			return 0;
		}

		if (positionals.length !== 1 || positionals[0] !== "check-content") {
			write(help);

			return 2;
		}

		const root = path.resolve(values.root);
		const config = await loadConfig(path.resolve(values.config));
		const { entries, issues } = await checkContent({
			config,
			storage: createFilesystemStorage({ root }),
		});

		/** Rather a wrong directory than an empty site, which should not pass. */
		if (entries === 0) {
			throw new Error(`There is no content in ${root}.`);
		}

		for (const [file, items] of Map.groupBy(issues, (issue) => issue.file)) {
			write(`${file}\n`);

			for (const issue of items) {
				write(`  ${issue.level.padEnd(7)}  ${describeIssue(issue, config)}\n`);
			}

			write("\n");
		}

		const errors = issues.filter((issue) => issue.level === "error").length;
		const warnings = issues.length - errors;

		write(
			`Checked ${pluralize(entries, "entry", "entries")}: ${pluralize(errors, "error")}, ${pluralize(warnings, "warning")}.\n`,
		);

		return errors > 0 || (values.strict && warnings > 0) ? 1 : 0;
	} catch (error) {
		write(`${error instanceof Error ? error.message : String(error)}\n`);

		return 2;
	}
}
