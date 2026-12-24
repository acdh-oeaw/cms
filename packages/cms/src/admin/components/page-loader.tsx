import type { ReactNode } from "react";

import { Loader } from "./ui/loader.tsx";

/** Shown while a page of the admin ui loads. */
export function PageLoader(): ReactNode {
	return (
		<div className="cms:flex cms:min-h-64 cms:items-center cms:justify-center cms:text-muted-fg">
			<Loader aria-label="Loading" />
		</div>
	);
}
