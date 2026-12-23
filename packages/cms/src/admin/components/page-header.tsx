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
		<div className="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div className="flex flex-col gap-1">
				<Heading>{title}</Heading>
				{description != null && <Text>{description}</Text>}
			</div>
			<div className="flex items-center gap-2">{children}</div>
		</div>
	);
}
