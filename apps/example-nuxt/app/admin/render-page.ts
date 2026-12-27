import { AdminNavigation } from "@acdh-oeaw/cms/admin/components/admin-navigation";
import { EntryEditor } from "@acdh-oeaw/cms/admin/components/entry-editor";
import { PageHeader } from "@acdh-oeaw/cms/admin/components/page-header";
import { getFileCount, getPageTitle } from "@acdh-oeaw/cms/admin/messages";
import {
	CollectionView,
	DashboardView,
	LoginView,
	MediaDetails,
	MediaGrid,
	MediaUploader,
} from "@acdh-oeaw/cms/admin/views";
import { Fragment, type ReactNode, createElement } from "react";
import { createRoot } from "react-dom/client";

import type { AdminPage } from "../../server/admin/load-page.ts";
import { config } from "../../shared/cms/config.ts";

/**
 * The admin ui is made of react components, which this renders below an element of a vue page. Without jsx, which nuxt
 * would compile for vue.
 */

function renderView(page: AdminPage): ReactNode {
	switch (page.view) {
		case "dashboard": {
			return createElement(DashboardView, page.props);
		}

		case "login": {
			return createElement(LoginView, page.props);
		}

		case "collection": {
			return createElement(CollectionView, page.props);
		}

		case "editor": {
			return createElement(EntryEditor, { ...page.props, config });
		}

		case "media-library": {
			const { media } = page.props;

			return createElement(
				Fragment,
				null,
				createElement(PageHeader, {
					title: getPageTitle(page.title),
					description: getFileCount(media.length),
				}),
				createElement(MediaUploader),
				createElement(MediaGrid, { media }),
			);
		}

		case "media-entry": {
			const { details, editor } = page.props;

			return createElement(
				Fragment,
				null,
				createElement(MediaDetails, details),
				createElement(EntryEditor, { ...editor, config }),
			);
		}
	}
}

/** The same as the layout of the adapters for astro, and next.js. */
function renderLayout(page: AdminPage): ReactNode {
	const view = renderView(page);

	if (!("navigation" in page)) {
		return createElement(
			"main",
			{ className: "cms:min-h-dvh cms:w-full cms:bg-muted cms:px-4 cms:py-8 cms:sm:px-6" },
			view,
		);
	}

	return createElement(
		"div",
		{ className: "cms:flex cms:min-h-dvh cms:flex-col cms:md:flex-row" },
		createElement(AdminNavigation, page.navigation),
		createElement(
			"main",
			{
				className: "cms:w-full cms:min-w-0 cms:flex-1 cms:px-4 cms:py-8 cms:sm:px-6 cms:lg:px-10",
			},
			createElement("div", { className: "cms:mx-auto cms:max-w-5xl" }, view),
		),
	);
}

/** Returns a function which removes it again. */
export function renderPage(container: Element, page: AdminPage): () => void {
	const root = createRoot(container);

	root.render(renderLayout(page));

	return () => {
		root.unmount();
	};
}
