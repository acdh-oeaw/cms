import { EntryEditor } from "@acdh-oeaw/cms/admin/components/entry-editor";
import { PageHeader } from "@acdh-oeaw/cms/admin/components/page-header";
import { getFileCount, getPageTitle } from "@acdh-oeaw/cms/admin/messages";
import { MediaDetails, MediaGrid, MediaUploader } from "@acdh-oeaw/cms/admin/views";
import { Fragment, type ReactNode, createElement } from "react";
import { createRoot } from "react-dom/client";

import { config } from "../../shared/cms/config.ts";
import type { ReactPage } from "./types.ts";

/**
 * The editor, and the media library, are still react components, which this renders below an element of a vue page.
 * Without jsx, which nuxt would compile for vue.
 */

function renderView(page: ReactPage): ReactNode {
	switch (page.view) {
		case "react-editor": {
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

/** Returns a function which removes it again. */
export function renderPage(container: Element, page: ReactPage): () => void {
	const root = createRoot(container);

	root.render(renderView(page));

	return () => {
		root.unmount();
	};
}
