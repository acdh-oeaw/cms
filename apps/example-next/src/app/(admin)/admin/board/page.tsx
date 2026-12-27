import { canPublish } from "@acdh-oeaw/cms";
import { PageHeader, PageLoader } from "@acdh-oeaw/cms/admin/components";
import { loadDashboard } from "@acdh-oeaw/cms/admin/pages";
import { getSession } from "@acdh-oeaw/cms/next";
import { notFound, redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { cms } from "../../../../cms/server.ts";
import { Board } from "./board.tsx";

async function DraftsBoard(): Promise<ReactNode> {
	const session = await getSession(cms);

	/** Checked here too, in case the proxy does not run. */
	if (session == null) {
		redirect("/admin/login?returnTo=%2Fadmin%2Fboard");
	}

	const page = await loadDashboard(cms, session);

	if (page.type === "not-found") {
		notFound();
	}

	if (page.type === "redirect") {
		redirect(page.location);
	}

	return <Board drafts={page.props.drafts} canPublish={canPublish(session)} />;
}

/**
 * An admin page of the app itself, with components of its own: only the data, and the client for the api, are from the
 * cms. It is built with nothing but public entry points of the package.
 */
export default function BoardPage(): ReactNode {
	return (
		<>
			<title>Board | Example CMS</title>
			<PageHeader
				title="Board"
				description="Move drafts between columns to request a review, or to publish them."
			/>
			<Suspense fallback={<PageLoader />}>
				<DraftsBoard />
			</Suspense>
		</>
	);
}
