import { AlertCircle, ChevronRight, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { PageHeader } from "../components/page-header.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import type { EntrySummary } from "../../summaries.ts";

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

/** Names a few missing languages, and counts more. */
function getMissingLabel(missing: ReadonlyArray<string>, count: number): string {
	return missing.length <= 2
		? `Not translated: ${missing.join(", ")}`
		: `Translated to ${String(count - missing.length)} of ${String(count)}`;
}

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
				<nav aria-label="Languages" className="cms:mb-4 cms:flex cms:flex-wrap cms:gap-1">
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
				<div className="cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-10 cms:text-center cms:text-sm cms:text-muted-fg">
					No entries yet.
				</div>
			) : (
				<Card className="cms:gap-0 cms:overflow-hidden cms:py-0">
					<ul className="cms:divide-y cms:divide-border" role="list">
						{entries.map((entry) => {
							const status = statusBadges[entry.status];

							return (
								<li key={entry.id}>
									<a
										href={`${url}/entries/${entry.id}${search}`}
										className="cms:flex cms:items-center cms:justify-between cms:gap-4 cms:px-4 cms:py-3 cms:-outline-offset-2 cms:hover:bg-muted"
									>
										<span className="cms:flex cms:min-w-0 cms:flex-col">
											<span className="cms:truncate cms:text-sm/6 cms:font-medium cms:text-fg">
												{entry.label}
											</span>
											<span className="cms:truncate cms:font-mono cms:text-xs/5 cms:text-muted-fg">
												{entry.id}
											</span>
										</span>
										<span className="cms:flex cms:shrink-0 cms:items-center cms:gap-2">
											{!entry.isValid && (
												/** Drafts can be saved before they are complete. */
												<Badge intent={entry.status === "published" ? "danger" : "warning"}>
													<AlertCircle aria-hidden="true" data-slot="icon" />
													{entry.status === "published" ? "Needs fixing" : "Incomplete"}
												</Badge>
											)}
											{(language != null
												? isMissing(entry)
												: entry.missingTranslations.length > 0) && (
												<Badge intent="outline">
													{language != null
														? "Not translated"
														: getMissingLabel(entry.missingTranslations, languages.length)}
												</Badge>
											)}
											{status != null && <Badge intent={status.intent}>{status.label}</Badge>}
											<ChevronRight aria-hidden="true" className="cms:size-4 cms:text-muted-fg" />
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
