import {
	Badge,
	Card,
	CardContent,
	Heading,
	LinkButton,
	Note,
	PageHeader,
	PageLoader,
	Table,
	Text,
	TextLink,
} from "@acdh-oeaw/cms/admin/components";
import { getSession } from "@acdh-oeaw/cms/next";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { cms } from "../../../../cms/server.ts";
import { routing } from "../../../../i18n/routing.ts";
import styles from "./page.module.css";

async function Statistics(): Promise<ReactNode> {
	/** Checked here too, in case the proxy does not run. */
	if ((await getSession(cms)) == null) {
		redirect("/admin/login?returnTo=%2Fadmin%2Fstatistics");
	}

	/** The admin ui is in english, but also counts what is only available in other languages. */
	const reader = cms.createReader().withLocale(routing.defaultLocale);
	const options = { includeUntranslated: true } as const;
	const [events, news, pages, people] = await Promise.all([
		reader.list("events", options),
		reader.list("news", options),
		reader.list("pages", options),
		reader.list("people", options),
	]);

	const { collections } = cms.config;
	const counts = [
		{ label: collections.events.label, count: events.length },
		{ label: collections.news.label, count: news.length },
		{ label: collections.pages.label, count: pages.length },
		{ label: collections.people.label, count: people.length },
	];

	const withoutImage = news.filter((entry) => entry.data.image == null).length;

	return (
		<>
			<PageHeader title="Statistics" description="An admin page of the app itself.">
				<LinkButton href="/admin/collections/news/new">New news entry</LinkButton>
			</PageHeader>

			<div className={styles.cards}>
				{counts.map(({ label, count }) => (
					<Card key={label}>
						<CardContent>
							<Text>{label}</Text>
							<p className={styles.count}>{count}</p>
						</CardContent>
					</Card>
				))}
			</div>

			<section aria-labelledby="news-heading" className={styles.section}>
				<Heading level={2} id="news-heading">
					News
				</Heading>
				{withoutImage > 0 && (
					<Note intent="info">{`${String(withoutImage)} of ${String(news.length)} without a cover image.`}</Note>
				)}
				<Table
					labelledBy="news-heading"
					columns={[
						{ label: "Title" },
						{ label: "Cover image" },
						{ label: "Authors", align: "end" },
					]}
					rows={news.map((entry) => [
						<TextLink key="title" href={`/admin/collections/news/entries/${entry.id}`}>
							{entry.isTranslated ? entry.data.title : entry.id}
						</TextLink>,
						entry.data.image != null ? (
							<Badge key="image" intent="success">
								Yes
							</Badge>
						) : (
							<Badge key="image" intent="warning">
								Missing
							</Badge>
						),
						entry.data.authors.length,
					])}
				/>
			</section>
		</>
	);
}

/** An admin page of the app itself, with the components of the admin ui, and a css module for its layout. */
export default function StatisticsPage(): ReactNode {
	return (
		<>
			<title>Statistics | Example CMS</title>
			<Suspense fallback={<PageLoader />}>
				<Statistics />
			</Suspense>
		</>
	);
}
