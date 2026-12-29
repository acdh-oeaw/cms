import { expect, test } from "bun:test";

import { getDashboard } from "../src/admin/shared/dashboard.ts";
import { getEntryListDescription, getInitials } from "../src/admin/shared/messages.ts";
import type { DashboardProps } from "../src/admin/page-props.ts";

test("lists collections, and singletons, and counts requested reviews", () => {
	const drafts = ["requested", "approved", undefined].map((status) => {
		return { review: status != null ? { status } : undefined };
	}) as unknown as DashboardProps["drafts"];

	expect(
		getDashboard({
			collections: [
				{ name: "media", href: "/admin/media", label: "Media", count: 0 },
				{ name: "news", href: "/admin/collections/news", label: "News", count: 1 },
			],
			singletons: [{ name: "home", label: "Home" }],
			drafts,
			previewUrl: "/",
		}),
	).toEqual({
		items: [
			{ href: "/admin/media", label: "Media", description: "0 entries", icon: "media" },
			{
				href: "/admin/collections/news",
				label: "News",
				description: "1 entry",
				icon: "collection",
			},
			{ href: "/admin/singletons/home", label: "Home", description: "Page", icon: "singleton" },
		],
		reviewCount: 1,
	});
});

test("describes how many entries are translated", () => {
	const list = { total: 3, translated: 2, language: undefined };

	expect(getEntryListDescription(list)).toBe("3 entries");
	expect(getEntryListDescription({ ...list, language: { id: "de-AT", label: "Deutsch" } })).toBe(
		"2 of 3 entries translated to Deutsch",
	);
});

test("initials are from the first two names", () => {
	expect(getInitials(" jane  van Doe")).toBe("JV");
	expect(getInitials("ed")).toBe("E");
});
