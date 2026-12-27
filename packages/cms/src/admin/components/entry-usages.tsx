import { type ReactNode, useEffect, useState } from "react";

import { type EditorTarget, createEntryClient } from "../../editor/client.ts";
import { Text } from "./ui/text.tsx";
import { UsageList } from "./usage-list.tsx";
import type { UsageSummary } from "../../summaries.ts";

/** Warns about other entries which use the entry, before it is deleted. Only loaded then, since it reads many entries. */
export function EntryUsages(props: { target: EditorTarget }): ReactNode {
	const { target } = props;
	const [usages, setUsages] = useState<ReadonlyArray<UsageSummary> | "error">();

	useEffect(() => {
		const controller = new AbortController();

		async function load(): Promise<void> {
			const result = await createEntryClient(target).loadUsages(controller.signal);

			if (!result.ok) {
				throw new Error(`Loading usages failed with status ${String(result.error.status)}.`);
			}

			setUsages(result.data.usages);
		}

		load().catch(() => {
			if (!controller.signal.aborted) {
				setUsages("error");
			}
		});

		return () => {
			controller.abort();
		};
	}, [target]);

	return (
		<div aria-live="polite" className="cms:mbs-4 cms:flex cms:flex-col cms:gap-2">
			{usages == null ? (
				<Text>Checking whether other entries use it…</Text>
			) : usages === "error" ? (
				<Text>Could not check whether other entries use it.</Text>
			) : usages.length === 0 ? (
				<Text>No other entries use it.</Text>
			) : (
				<>
					<Text className="cms:text-danger-subtle-fg">
						{usages.length === 1
							? "Another entry still uses it, and would lose the link or reference:"
							: `${String(usages.length)} other entries still use it, and would lose the link or reference:`}
					</Text>
					<UsageList usages={usages} openInNewTab={true} />
				</>
			)}
		</div>
	);
}
