import { AlertCircle, ChevronRight, Plus } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

import { PageHeader } from "../components/page-header.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { Button, buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import { SearchField, SearchInput } from "../components/ui/search-field.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../components/ui/select.tsx";
import { useEntryFilter } from "../components/use-entry-filter.ts";
import {
	type EntryFilterStatus,
	addEntryFilter,
	entryFilterStatuses,
	filterEntries,
	hasStatus,
	isUntranslated,
} from "../shared/entry-filter.ts";
import type { CollectionProps, EntrySummary } from "../page-props.ts";

const statusBadges = {
	changed: { label: "Unpublished changes", intent: "warning" },
	draft: { label: "Not published yet", intent: "secondary" },
	published: undefined,
} as const;

const filterLabels: Readonly<Record<EntryFilterStatus, string>> = {
	changed: "Unpublished changes",
	draft: "Not published yet",
	invalid: "Incomplete, or needs fixing",
	untranslated: "Not translated",
};

/** Keys of the select cannot be empty. */
const allOption = "all";

/** Names a few missing languages, and counts more. */
function getMissingLabel(missing: ReadonlyArray<string>, count: number): string {
	return missing.length <= 2
		? `Not translated: ${missing.join(", ")}`
		: `Translated to ${String(count - missing.length)} of ${String(count)}`;
}

/** Needs to be hydrated for the search, and the filter, which are hidden until then. */
export function CollectionView(props: CollectionProps): ReactNode {
	const { name, label, languages } = props;

	const { filter, setFilter, isHydrated } = useEntryFilter();
	const searchRef = useRef<HTMLInputElement>(null);

	const url = `/admin/collections/${name}`;
	const language = languages.find((item) => item.isSelected);
	/** Opens the editor in the same language. */
	const search = language != null ? `?locale=${encodeURIComponent(language.id)}` : "";

	const isMissing = (entry: EntrySummary): boolean =>
		language != null && isUntranslated(entry, language.label);
	/** What is left to translate goes last. */
	const entries = props.entries.toSorted((a, b) => Number(isMissing(a)) - Number(isMissing(b)));
	const translated = entries.filter((entry) => !isMissing(entry)).length;
	const visible = filterEntries(entries, filter, language?.label);
	const isFiltered = filter.query.trim() !== "" || filter.status != null;
	const statuses = entryFilterStatuses
		.map((status) => {
			const { length } = entries.filter((entry) => hasStatus(entry, status, language?.label));

			return { status, count: length };
		})
		/** Only what there is, and what is selected, e.g. in a shared url. */
		.filter((item) => item.count > 0 || item.status === filter.status);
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
								href={`${url}${addEntryFilter(item.id != null ? `?locale=${encodeURIComponent(item.id)}` : "", filter)}`}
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
			{entries.length > 0 && (
				/** The admin ui is in english, independent of the browser's language. */
				<I18nProvider locale="en-GB">
					<div
						className={`cms:mb-4 cms:flex cms:flex-col cms:gap-2 cms:sm:flex-row cms:sm:items-center ${isHydrated ? "" : "cms:invisible"}`}
					>
						<SearchField
							aria-label="Search entries"
							value={filter.query}
							onChange={(query) => {
								setFilter({ ...filter, query });
							}}
							className="cms:sm:max-w-80"
						>
							<SearchInput ref={searchRef} placeholder="Search by title, or id…" />
						</SearchField>
						{statuses.length > 0 && (
							<Select
								aria-label="Show"
								value={filter.status ?? allOption}
								onChange={(key) => {
									setFilter({
										...filter,
										status: entryFilterStatuses.find((status) => status === key),
									});
								}}
								className="cms:sm:max-w-72"
							>
								<SelectTrigger />
								<SelectContent>
									<SelectItem id={allOption}>All entries</SelectItem>
									{statuses.map((item) => (
										<SelectItem key={item.status} id={item.status}>
											{`${filterLabels[item.status]} (${String(item.count)})`}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						)}
						<p role="status" className="cms:text-sm/6 cms:text-muted-fg cms:sm:ms-auto">
							{isFiltered && `${String(visible.length)} of ${count}`}
						</p>
					</div>
				</I18nProvider>
			)}
			{entries.length > 0 && visible.length === 0 ? (
				<div className="cms:flex cms:flex-col cms:items-center cms:gap-4 cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-10 cms:text-center cms:text-sm cms:text-muted-fg">
					No entries match.
					<Button
						intent="outline"
						size="sm"
						onPress={() => {
							setFilter({ query: "" });
							/** This button is gone then. */
							searchRef.current?.focus();
						}}
					>
						Show all entries
					</Button>
				</div>
			) : entries.length === 0 ? (
				<div className="cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-10 cms:text-center cms:text-sm cms:text-muted-fg">
					No entries yet.
				</div>
			) : (
				<Card className="cms:gap-0 cms:overflow-hidden cms:py-0">
					<ul className="cms:divide-y cms:divide-border" role="list">
						{visible.map((entry) => {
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
