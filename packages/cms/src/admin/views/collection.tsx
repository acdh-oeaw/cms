import { AlertCircle, ChevronRight, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { PageHeader } from "../components/page-header.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import type { EntrySummary } from "../server.ts";

export interface CollectionViewProps {
	name: string;
	label: string;
	entries: ReadonlyArray<EntrySummary>;
}

const statusBadges = {
	changed: { label: "Unpublished changes", intent: "warning" },
	draft: { label: "Not published yet", intent: "secondary" },
	published: undefined,
} as const;

export function CollectionView(props: CollectionViewProps): ReactNode {
	const { name, label, entries } = props;

	return (
		<>
			<PageHeader
				title={label}
				description={`${String(entries.length)} ${entries.length === 1 ? "entry" : "entries"}`}
			>
				<a href={`/admin/collections/${name}/new`} className={buttonStyles()}>
					<Plus aria-hidden="true" />
					New entry
				</a>
			</PageHeader>
			{entries.length === 0 ? (
				<div className="rounded-lg border border-dashed border-input p-10 text-center text-sm text-muted-fg">
					No entries yet.
				</div>
			) : (
				<Card className="gap-0 overflow-hidden py-0">
					<ul className="divide-y divide-border" role="list">
						{entries.map((entry) => {
							const status = statusBadges[entry.status];

							return (
								<li key={entry.id}>
									<a
										href={`/admin/collections/${name}/entries/${entry.id}`}
										className="flex items-center justify-between gap-4 px-4 py-3 -outline-offset-2 hover:bg-muted"
									>
										<span className="flex min-w-0 flex-col">
											<span className="truncate text-sm/6 font-medium text-fg">{entry.label}</span>
											<span className="truncate font-mono text-xs/5 text-muted-fg">{entry.id}</span>
										</span>
										<span className="flex shrink-0 items-center gap-2">
											{!entry.isValid && (
												<Badge intent="danger">
													<AlertCircle aria-hidden="true" data-slot="icon" />
													Needs fixing
												</Badge>
											)}
											{entry.missingTranslations.length > 0 && (
												<Badge intent="outline">
													Not translated: {entry.missingTranslations.join(", ")}
												</Badge>
											)}
											{status != null && <Badge intent={status.intent}>{status.label}</Badge>}
											<ChevronRight aria-hidden="true" className="size-4 text-muted-fg" />
										</span>
									</a>
								</li>
							);
						})}
					</ul>
				</Card>
			)}
		</>
	);
}
