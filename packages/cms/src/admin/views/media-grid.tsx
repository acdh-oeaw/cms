import { FileText } from "lucide-react";
import type { ReactNode } from "react";

import type { ReferenceOption } from "../server.ts";

export interface MediaGridProps {
	media: ReadonlyArray<ReferenceOption>;
}

export function MediaGrid(props: MediaGridProps): ReactNode {
	const { media } = props;

	return media.length === 0 ? (
		<p className="mt-8 text-sm text-muted-fg">No files uploaded yet.</p>
	) : (
		<ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" role="list">
			{media.map((item) => {
				return (
					<li key={item.id}>
						<a
							href={`/admin/media/${item.id}`}
							className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2 text-xs shadow-xs transition hover:border-input hover:bg-muted"
						>
							{item.thumbnailUrl != null ? (
								<img
									src={item.thumbnailUrl}
									alt=""
									loading="lazy"
									className="aspect-square w-full rounded-md bg-muted object-contain"
								/>
							) : (
								<span className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-muted text-muted-fg uppercase">
									<FileText aria-hidden="true" className="size-6" />
									{item.contentType?.split("/")[1] ?? "file"}
								</span>
							)}
							<span className="truncate px-1 pb-1 font-medium text-fg">{item.label}</span>
						</a>
					</li>
				);
			})}
		</ul>
	);
}
