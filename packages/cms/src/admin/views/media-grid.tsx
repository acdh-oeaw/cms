import { FileText } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

import { filterMedia } from "../../editor/options.ts";
import { getContentTypeLabel } from "../../shared/content-types.ts";
import type { ReferenceOption } from "../../summaries.ts";
import { Button } from "../components/ui/button.tsx";
import { SearchField, SearchInput } from "../components/ui/search-field.tsx";
import { useEntryFilter } from "../components/use-entry-filter.ts";
import { getFileCount } from "../shared/messages.ts";

export interface MediaGridProps {
	media: ReadonlyArray<ReferenceOption>;
}

/** Needs to be hydrated for the search, which is hidden until then. */
export function MediaGrid(props: MediaGridProps): ReactNode {
	const { media } = props;

	const { filter, setFilter, isHydrated } = useEntryFilter();
	const searchRef = useRef<HTMLInputElement>(null);
	const visible = filterMedia(media, filter.query);

	if (media.length === 0) {
		return <p className="cms:mt-8 cms:text-sm cms:text-muted-fg">No files uploaded yet.</p>;
	}

	return (
		<>
			{/** The admin ui is in english, independent of the browser's language. */}
			<I18nProvider locale="en-GB">
				<div
					className={`cms:mt-8 cms:mb-4 cms:flex cms:flex-col cms:gap-2 cms:sm:flex-row cms:sm:items-center ${isHydrated ? "" : "cms:invisible"}`}
				>
					<SearchField
						aria-label="Search files"
						value={filter.query}
						onChange={(query) => {
							setFilter({ query });
						}}
						className="cms:sm:max-w-80"
					>
						<SearchInput ref={searchRef} placeholder="Search by label, or description…" />
					</SearchField>
					<p role="status" className="cms:text-sm/6 cms:text-muted-fg cms:sm:ms-auto">
						{filter.query.trim() !== "" &&
							`${String(visible.length)} of ${getFileCount(media.length)}`}
					</p>
				</div>
			</I18nProvider>
			{visible.length === 0 ? (
				<div className="cms:flex cms:flex-col cms:items-center cms:gap-4 cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-10 cms:text-center cms:text-sm cms:text-muted-fg">
					No files match.
					<Button
						intent="outline"
						size="sm"
						onPress={() => {
							setFilter({ query: "" });
							/** This button is gone then. */
							searchRef.current?.focus();
						}}
					>
						Show all files
					</Button>
				</div>
			) : (
				<MediaList media={visible} />
			)}
		</>
	);
}

function MediaList(props: MediaGridProps): ReactNode {
	const { media } = props;

	return (
		<ul
			className="cms:grid cms:grid-cols-2 cms:gap-4 cms:sm:grid-cols-3 cms:lg:grid-cols-5"
			role="list"
		>
			{media.map((item) => {
				return (
					<li key={item.id}>
						<a
							href={`/admin/media/${item.id}`}
							className="cms:flex cms:flex-col cms:gap-2 cms:rounded-lg cms:border cms:border-border cms:bg-card cms:p-2 cms:text-xs cms:shadow-xs cms:transition cms:hover:border-input cms:hover:bg-muted"
						>
							{item.thumbnailUrl != null ? (
								<img
									src={item.thumbnailUrl}
									alt=""
									loading="lazy"
									className="cms:aspect-square cms:w-full cms:rounded-md cms:bg-muted cms:object-contain"
								/>
							) : (
								<span className="cms:flex cms:aspect-square cms:w-full cms:flex-col cms:items-center cms:justify-center cms:gap-1 cms:rounded-md cms:bg-muted cms:text-muted-fg cms:uppercase">
									<FileText aria-hidden="true" className="cms:size-6" />
									{getContentTypeLabel(item.contentType)}
								</span>
							)}
							<span className="cms:truncate cms:px-1 cms:pb-1 cms:font-medium cms:text-fg">
								{item.label}
							</span>
						</a>
					</li>
				);
			})}
		</ul>
	);
}
