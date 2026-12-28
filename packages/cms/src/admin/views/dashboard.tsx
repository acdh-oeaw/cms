import { ChevronRight, Eye, FileText, Image, PanelsTopLeft } from "lucide-react";
import type { ReactNode } from "react";

import { mediaCollectionName } from "../../shared/media-collection.ts";
import { PageHeader } from "../components/page-header.tsx";
import { ReviewBadge } from "../components/review-badge.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import { Heading } from "../components/ui/heading.tsx";
import { getReviewDescription, navigationSections } from "../shared/messages.ts";
import type { DashboardProps } from "../page-props.ts";

export function DashboardView(props: DashboardProps): ReactNode {
	const { collections, singletons, drafts, previewUrl } = props;

	const reviewCount = drafts.filter((link) => link.review?.status === "requested").length;

	return (
		<>
			<PageHeader
				title="Dashboard"
				description="Edit the website's content, and manage its media."
			/>
			<ul className="cms:grid cms:gap-4 cms:sm:grid-cols-2 cms:lg:grid-cols-3" role="list">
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
								className="cms:flex cms:items-center cms:gap-4 cms:rounded-lg cms:border cms:border-border cms:bg-card cms:p-4 cms:shadow-xs cms:transition cms:hover:border-input cms:hover:bg-muted"
							>
								<span className="cms:flex cms:size-10 cms:shrink-0 cms:items-center cms:justify-center cms:rounded-lg cms:bg-primary-subtle cms:text-primary-subtle-fg">
									<Icon aria-hidden="true" className="cms:size-5" />
								</span>
								<span className="cms:flex cms:min-w-0 cms:flex-col">
									<span className="cms:truncate cms:text-sm/6 cms:font-medium cms:text-fg">
										{item.label}
									</span>
									<span className="cms:text-sm/6 cms:text-muted-fg">{item.description}</span>
								</span>
							</a>
						</li>
					);
				})}
			</ul>

			<section aria-labelledby="drafts-heading" className="cms:mt-12">
				<div className="cms:mb-4 cms:flex cms:flex-wrap cms:items-center cms:justify-between cms:gap-4">
					<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-3">
						<Heading level={2} id="drafts-heading">
							Unpublished drafts
						</Heading>
						{reviewCount > 0 && (
							<Badge intent="info">{`${String(reviewCount)} ready for review`}</Badge>
						)}
					</div>
					{drafts.length > 0 && (
						<a
							href={previewUrl}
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
					<div className="cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-8 cms:text-center cms:text-sm cms:text-muted-fg">
						There are no unpublished drafts.
					</div>
				) : (
					<Card className="cms:gap-0 cms:overflow-hidden cms:py-0">
						<ul className="cms:divide-y cms:divide-border" role="list">
							{drafts.map((link) => {
								return (
									<li key={link.href}>
										<a
											href={link.href}
											className="cms:flex cms:items-center cms:justify-between cms:gap-4 cms:px-4 cms:py-3 cms:-outline-offset-2 cms:hover:bg-muted"
										>
											<span className="cms:flex cms:min-w-0 cms:flex-col">
												<span className="cms:truncate cms:text-sm/6 cms:font-medium cms:text-fg">
													{link.label}
												</span>
												{link.review != null && (
													/** In the time zone of the server, which the browser may not be in when hydrating. */
													<span
														className="cms:truncate cms:text-sm/6 cms:text-muted-fg"
														suppressHydrationWarning={true}
													>
														{getReviewDescription(link.review)}
													</span>
												)}
											</span>
											<span className="cms:flex cms:shrink-0 cms:items-center cms:gap-2">
												{link.review != null && <ReviewBadge status={link.review.status} />}
												<Badge intent="secondary">{link.section ?? navigationSections.site}</Badge>
												<ChevronRight aria-hidden="true" className="cms:size-4 cms:text-muted-fg" />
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
