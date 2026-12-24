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
	/** Empty for collections without translated fields. */
	languages: ReadonlyArray<{ id: string; label: string; isSelected: boolean }>;
}

const statusBadges = {
	changed: { label: "Unpublished changes", intent: "warning" },
	draft: { label: "Not published yet", intent: "secondary" },
	published: undefined,
} as const;

export function CollectionView(props: CollectionViewProps): ReactNode {
	const { name, label, languages } = props;

	const url = `/admin/collections/${name}`;
	const language = languages.find((item) => item.isSelected);
	/** Opens the editor in the same language. */
	const search = language != null ? `?locale=${encodeURIComponent(language.id)}` : "";

	const isMissing = (entry: EntrySummary): boolean =>
		language != null && entry.missingTranslations.includes(language.label);
	/** What is left to translate goes last. */
	const entries = props.entries.toSorted((a, b) => Number(isMissing(a)) - Number(isMissing(b)));
	const translated = entries.filter((entry) => !isMissing(entry)).length;
	const count = `${String(entries.length)} ${entries.length === 1 ? "entry" : "entries"}`;

	return (
		<>
			<PageHeader
				title={label}
				description={
					language != null
						? `${String(translated)} of ${count} translated to ${language.label}`
						: count
				}
			>
				<a href={`${url}/new${search}`} className={buttonStyles()}>
					<Plus aria-hidden="true" />
					New entry
				</a>
			</PageHeader>
			{languages.length > 0 && (
				<nav aria-label="Languages" className="mb-4 flex flex-wrap gap-1">
					{[{ id: null, label: "All languages", isSelected: language == null }, ...languages].map(
						(item) => (
							<a
								key={item.id}
								href={item.id != null ? `${url}?locale=${encodeURIComponent(item.id)}` : url}
								aria-current={item.isSelected ? "page" : undefined}
								className={buttonStyles({
									intent: item.isSelected ? "secondary" : "plain",
									size: "sm",
								})}
							>
								{item.label}
							</a>
						),
					)}
				</nav>
			)}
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
										href={`${url}/entries/${entry.id}${search}`}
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
											{(language != null
												? isMissing(entry)
												: entry.missingTranslations.length > 0) && (
												<Badge intent="outline">
													{language != null
														? "Not translated"
														: `Not translated: ${entry.missingTranslations.join(", ")}`}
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
