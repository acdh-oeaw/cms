"use client";

/** The boundary between the pages of the admin ui, which run on the server, and what is hydrated in the browser. */

import { usePathname } from "next/navigation.js";
import { type ReactNode, useSyncExternalStore } from "react";

import {
	AdminNavigation as BaseAdminNavigation,
	type AdminNavigationProps,
} from "../admin/components/admin-navigation.tsx";
import { EntryEditor, type EntryEditorProps } from "../admin/components/entry-editor.tsx";
import { MediaUploader as BaseMediaUploader } from "../admin/components/media-uploader.tsx";
import { Loader } from "../admin/components/ui/loader.tsx";
import { getCurrentRoute } from "../admin/current-route.ts";
import type { Config } from "../schema/config.ts";

export { PageHeader } from "../admin/components/page-header.tsx";
export { CollectionView } from "../admin/views/collection.tsx";
export { DashboardView } from "../admin/views/dashboard.tsx";
export { LoginView } from "../admin/views/login.tsx";
export { MediaDetails } from "../admin/views/media-details.tsx";
export { MediaGrid } from "../admin/views/media-grid.tsx";

function subscribe(): () => void {
	return () => {
		/** Never changes after hydration. */
	};
}

/** Shown while a page of the admin ui loads. */
export function PageLoader(): ReactNode {
	return (
		<div className="flex min-h-64 items-center justify-center text-muted-fg">
			<Loader aria-label="Loading" />
		</div>
	);
}

/** Editors depend on the browser, e.g. its time zone, so they are not rendered on the server. */
function ClientOnly(props: { children: () => ReactNode }): ReactNode {
	const isHydrated = useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);

	return isHydrated ? props.children() : null;
}

export function AdminNavigation(props: Omit<AdminNavigationProps, "currentRoute">): ReactNode {
	return (
		<BaseAdminNavigation {...props} currentRoute={getCurrentRoute(props.sections, usePathname())} />
	);
}

export function MediaUploader(): ReactNode {
	return <ClientOnly>{() => <BaseMediaUploader />}</ClientOnly>;
}

/**
 * Creates the editor for the app's config, which is not serialisable, so the app must import it in a module with
 * `"use client"`.
 */
export function createEntryEditor(
	config: Config,
): (props: Omit<EntryEditorProps, "config">) => ReactNode {
	return function CmsEntryEditor(props) {
		return <ClientOnly>{() => <EntryEditor {...props} config={config} />}</ClientOnly>;
	};
}
