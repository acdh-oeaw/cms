import type { ReactNode } from "react";

import type { ReviewSummary } from "../../summaries.ts";
import { reviewLabels } from "../shared/messages.ts";
import { Badge } from "./ui/badge.tsx";

const intents = {
	approved: "success",
	"changes-requested": "warning",
	requested: "info",
} as const;

export interface ReviewBadgeProps {
	status: ReviewSummary["status"];
}

export function ReviewBadge(props: ReviewBadgeProps): ReactNode {
	const { status } = props;

	return <Badge intent={intents[status]}>{reviewLabels[status]}</Badge>;
}
