import type { ReactNode } from "react";

import { Loader } from "./ui/loader.tsx";

/** Shown while a page of the admin ui loads. */
export function PageLoader(): ReactNode {
	return (
		<div className="flex min-h-64 items-center justify-center text-muted-fg">
			<Loader aria-label="Loading" />
		</div>
	);
}
