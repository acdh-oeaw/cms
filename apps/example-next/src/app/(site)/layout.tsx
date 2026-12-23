import type { Metadata } from "next";
import { draftMode } from "next/headers";
import type { ReactNode } from "react";

import { cms } from "../../cms/server.ts";
import "./layout.css";

export const metadata: Metadata = {
	title: { default: "Example", template: "%s | Example" },
	icons: "/logo.svg",
};

async function PreviewNote(): Promise<ReactNode> {
	const { isEnabled } = await draftMode();

	if (!isEnabled) {
		return null;
	}

	const drafts = await cms.drafts.list();

	/** Not a `<Link>`, which could be prefetched, and end the preview. */
	return (
		<p role="status">
			Preview with {drafts.length} drafts. <a href="/api/cms/preview/exit">Exit preview</a>
		</p>
	);
}

export default function Layout(props: { children: ReactNode }): ReactNode {
	const { children } = props;

	return (
		<html lang="en">
			<body>
				<PreviewNote />
				<nav>
					<a href="/">Home</a> | <a href="/about">About</a> | <a href="/news">News</a> |{" "}
					<a href="/events">Events</a> | <a href="/search">Search</a> | <a href="/admin">Admin</a>
				</nav>
				<main>{children}</main>
			</body>
		</html>
	);
}
