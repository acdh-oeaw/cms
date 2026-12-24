import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "../components/ui/badge.tsx";
import { buttonStyles } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import { Heading } from "../components/ui/heading.tsx";
import { Text, TextLink } from "../components/ui/text.tsx";

export interface MediaDetailsProps {
	contentType: string;
	/** Of the file as uploaded. */
	fileUrl: string;
	/** Only for images. */
	imageUrl?: string;
	/** Of the image in pixels, if known, to reserve space for it while it loads. */
	width?: number;
	height?: number;
	usages: ReadonlyArray<{ href: string; label: string; isDraft: boolean }>;
}

/** Shown above the editor for a media entry. */
export function MediaDetails(props: MediaDetailsProps): ReactNode {
	const { contentType, fileUrl, imageUrl, width, height, usages } = props;

	const hasDimensions = width != null && height != null;

	return (
		<Card className="cms:mb-8 cms:flex-col cms:gap-6 cms:px-6 cms:sm:flex-row">
			{imageUrl != null ? (
				<img
					src={imageUrl}
					alt=""
					{...(hasDimensions ? { width, height } : {})}
					className={`cms:max-h-80 cms:w-full cms:rounded-md cms:bg-muted cms:object-contain cms:sm:w-80 ${hasDimensions ? "" : "cms:h-80"}`}
				/>
			) : (
				<span className="cms:flex cms:h-40 cms:w-full cms:items-center cms:justify-center cms:rounded-md cms:bg-muted cms:text-muted-fg cms:uppercase cms:sm:w-80">
					{contentType.split("/")[1]}
				</span>
			)}
			<div className="cms:flex cms:min-w-0 cms:flex-col cms:gap-4">
				<a
					href={fileUrl}
					target="_blank"
					rel="noreferrer"
					className={buttonStyles({ intent: "outline", size: "sm", className: "cms:w-fit" })}
				>
					<ExternalLink aria-hidden="true" />
					Open original file
				</a>
				<section aria-labelledby="usages-heading" className="cms:flex cms:flex-col cms:gap-2">
					<Heading level={3} id="usages-heading">
						Used in
					</Heading>
					{usages.length === 0 ? (
						<Text>Not used anywhere yet - it can be deleted.</Text>
					) : (
						<ul className="cms:flex cms:flex-col cms:gap-1 cms:text-sm/6" role="list">
							{usages.map((usage) => {
								return (
									<li
										key={`${usage.href}-${String(usage.isDraft)}`}
										className="cms:flex cms:flex-wrap cms:items-center cms:gap-2"
									>
										<TextLink href={usage.href}>{usage.label}</TextLink>
										{usage.isDraft && <Badge intent="secondary">Draft</Badge>}
									</li>
								);
							})}
						</ul>
					)}
				</section>
			</div>
		</Card>
	);
}
