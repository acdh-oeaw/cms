import { FileText } from "lucide-react";
import type { ReactNode } from "react";

import { getContentTypeLabel } from "../../shared/content-types.ts";
import type { ReferenceOption } from "../../summaries.ts";

export interface MediaGridProps {
	media: ReadonlyArray<ReferenceOption>;
}

export function MediaGrid(props: MediaGridProps): ReactNode {
	const { media } = props;

	return media.length === 0 ? (
		<p className="cms:mt-8 cms:text-sm cms:text-muted-fg">No files uploaded yet.</p>
	) : (
		<ul
			className="cms:mt-8 cms:grid cms:grid-cols-2 cms:gap-4 cms:sm:grid-cols-3 cms:lg:grid-cols-5"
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
