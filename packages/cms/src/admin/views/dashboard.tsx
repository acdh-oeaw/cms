import { ChevronRight, Eye, FileText, Image, PanelsTopLeft } from "lucide-react";
import type { ReactNode } from "react";

import { mediaCollectionName } from "../../media/collection.ts";
import { PageHeader } from "../components/page-header.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import { Heading } from "../components/ui/heading.tsx";

export interface DashboardViewProps {
	collections: ReadonlyArray<{ name: string; href: string; label: string; count: number }>;
	singletons: ReadonlyArray<{ name: string; label: string }>;
	drafts: ReadonlyArray<{
		href: string;
		label: string;
		section: string;
		reviewRequest?: { requestedBy: { name: string }; requestedAt: string };
	}>;
}

function formatDate(value: string): string {
	return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function DashboardView(props: DashboardViewProps): ReactNode {
	const { collections, singletons, drafts } = props;

	const reviewCount = drafts.filter((link) => link.reviewRequest != null).length;

	return (
		<>
			<PageHeader
				title="Dashboard"
				description="Edit the website's content, and manage its media."
			/>
			<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list">
				{[
					...collections.map((collection) => {
						return {
							href: collection.href,
							label: collection.label,
							description: `${String(collection.count)} ${collection.count === 1 ? "entry" : "entries"}`,
							icon: collection.name === mediaCollectionName ? Image : FileText,
						};
					}),
					...singletons.map((singleton) => {
						return {
							href: `/admin/singletons/${singleton.name}`,
							label: singleton.label,
							description: "Page",
							icon: PanelsTopLeft,
						};
					}),
				].map((item) => {
					const Icon = item.icon;

					return (
						<li key={item.href}>
							<a
								href={item.href}
								className="flex items-center gap-4 rounded-lg border border-border bg-card p-4 shadow-xs transition hover:border-input hover:bg-muted"
							>
								<span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary-subtle-fg">
									<Icon aria-hidden="true" className="size-5" />
								</span>
								<span className="flex min-w-0 flex-col">
									<span className="truncate text-sm/6 font-medium text-fg">{item.label}</span>
									<span className="text-sm/6 text-muted-fg">{item.description}</span>
								</span>
							</a>
						</li>
					);
				})}
			</ul>

			<section aria-labelledby="drafts-heading" className="mt-12">
				<div className="mb-4 flex flex-wrap items-center justify-between gap-4">
					<div className="flex flex-wrap items-center gap-3">
						<Heading level={2} id="drafts-heading">
							Unpublished drafts
						</Heading>
						{reviewCount > 0 && (
							<Badge intent="info">{`${String(reviewCount)} ready for review`}</Badge>
						)}
					</div>
					{drafts.length > 0 && (
						<a
							href="/?preview"
							target="_blank"
							rel="noreferrer"
							className={buttonStyles({ intent: "outline", size: "sm" })}
						>
							<Eye aria-hidden="true" />
							Preview site with drafts
						</a>
					)}
				</div>
				{drafts.length === 0 ? (
					<div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-fg">
						There are no unpublished drafts.
					</div>
				) : (
					<Card className="gap-0 overflow-hidden py-0">
						<ul className="divide-y divide-border" role="list">
							{drafts.map((link) => {
								return (
									<li key={link.href}>
										<a
											href={link.href}
											className="flex items-center justify-between gap-4 px-4 py-3 -outline-offset-2 hover:bg-muted"
										>
											<span className="flex min-w-0 flex-col">
												<span className="truncate text-sm/6 font-medium text-fg">{link.label}</span>
												{link.reviewRequest != null && (
													<span className="truncate text-sm/6 text-muted-fg">
														{`Review requested by ${link.reviewRequest.requestedBy.name}, ${formatDate(link.reviewRequest.requestedAt)}`}
													</span>
												)}
											</span>
											<span className="flex shrink-0 items-center gap-2">
												{link.reviewRequest != null && (
													<Badge intent="info">Ready for review</Badge>
												)}
												<Badge intent="secondary">{link.section}</Badge>
												<ChevronRight aria-hidden="true" className="size-4 text-muted-fg" />
											</span>
										</a>
									</li>
								);
							})}
						</ul>
					</Card>
				)}
			</section>
		</>
	);
}
