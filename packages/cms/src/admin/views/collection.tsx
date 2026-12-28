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
import { entryFilterStatuses } from "../shared/entry-filter.ts";
import { getEntryList } from "../shared/entry-list.ts";
import { entryStatusLabels, getEntryCount, getMissingTranslations } from "../shared/messages.ts";
import type { CollectionProps } from "../page-props.ts";

const statusIntents = { changed: "warning", draft: "secondary" } as const;

/** Keys of the select cannot be empty. */
const allOption = "all";

/** Needs to be hydrated for the search, and the filter, which are hidden until then. */
export function CollectionView(props: CollectionProps): ReactNode {
	const { label, languages } = props;

	const { filter, setFilter, isHydrated } = useEntryFilter();
	const searchRef = useRef<HTMLInputElement>(null);

	const list = getEntryList(props, filter);
	const { items, language, statuses } = list;
	const count = getEntryCount(list.total);

	return (
		<>
			<PageHeader
				title={label}
				description={
					language != null
						? `${String(list.translated)} of ${count} translated to ${language.label}`
						: count
				}
			>
				<a href={list.newEntryHref} className={buttonStyles()}>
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
								href={list.getLanguageHref(item.id)}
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
			{list.total > 0 && (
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
											{`${entryStatusLabels[item.status]} (${String(item.count)})`}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						)}
						<p role="status" className="cms:text-sm/6 cms:text-muted-fg cms:sm:ms-auto">
							{list.isFiltered && `${String(items.length)} of ${count}`}
						</p>
					</div>
				</I18nProvider>
			)}
			{list.total > 0 && items.length === 0 ? (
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
			) : list.total === 0 ? (
				<div className="cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-10 cms:text-center cms:text-sm cms:text-muted-fg">
					No entries yet.
				</div>
			) : (
				<Card className="cms:gap-0 cms:overflow-hidden cms:py-0">
					<ul className="cms:divide-y cms:divide-border" role="list">
						{items.map(({ entry, href, isUntranslated }) => {
							const { status } = entry;

							return (
								<li key={entry.id}>
									<a
										href={href}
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
											{isUntranslated && (
												<Badge intent="outline">
													{language != null
														? "Not translated"
														: getMissingTranslations(entry.missingTranslations, languages.length)}
												</Badge>
											)}
											{status !== "published" && (
												<Badge intent={statusIntents[status]}>{entryStatusLabels[status]}</Badge>
											)}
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
