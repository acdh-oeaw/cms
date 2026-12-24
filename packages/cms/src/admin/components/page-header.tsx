import type { ReactNode } from "react";

import { Heading } from "./ui/heading.tsx";
import { Text } from "./ui/text.tsx";

export interface PageHeaderProps {
	title: string;
	description?: string;
	/** Links and buttons. */
	children?: ReactNode;
}

export function PageHeader(props: PageHeaderProps): ReactNode {
	const { title, description, children } = props;

	return (
		<div className="cms:mb-8 cms:flex cms:flex-wrap cms:items-end cms:justify-between cms:gap-4">
			<div className="cms:flex cms:flex-col cms:gap-1">
				<Heading>{title}</Heading>
				{description != null && <Text>{description}</Text>}
			</div>
			<div className="cms:flex cms:items-center cms:gap-2">{children}</div>
		</div>
	);
}
