"use client";

/** The boundary between the pages of the admin ui, which run on the server, and what is hydrated in the browser. */

import { usePathname } from "next/navigation.js";
import { type ReactNode, useState, useSyncExternalStore } from "react";

import {
	AdminNavigation as BaseAdminNavigation,
	type AdminNavigationProps,
} from "../admin/components/admin-navigation.tsx";
import type { EditorBlocks } from "../admin/components/block-editor.tsx";
import { EntryEditor, type EntryEditorProps } from "../admin/components/entry-editor.tsx";
import { getCurrentRoute } from "../admin/current-route.ts";
import type { Config } from "../schema/config.ts";

function subscribe(): () => void {
	return () => {
		/** Never changes after hydration. */
	};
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

/**
 * Next.js keeps the state of pages which were visited before, and refreshes them, but the entry can have changed since. The
 * editor starts again with the latest version, unless this would discard unsaved changes: these are merged when saving.
 */
function LatestEntryEditor(props: EntryEditorProps): ReactNode {
	const { revision, target } = props;
	const entry = JSON.stringify(target);

	const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
	const [latest, setLatest] = useState({ entry, revision, key: 0 });

	if (latest.entry !== entry || latest.revision !== revision) {
		const isKept = latest.entry === entry && hasUnsavedChanges;

		setLatest({ entry, revision, key: isKept ? latest.key : latest.key + 1 });
	}

	return <EntryEditor key={latest.key} {...props} onUnsavedChange={setHasUnsavedChanges} />;
}

/**
 * Creates the editor for the app's config, which is not serialisable, so the app must import it in a module with
 * `"use client"`.
 */
export function createEntryEditor(
	config: Config,
	options: {
		/** Components for custom blocks, and sections, by name, see `BlockComponents`. */
		blocks?: EditorBlocks;
	} = {},
): (props: Omit<EntryEditorProps, "blocks" | "config" | "onUnsavedChange">) => ReactNode {
	const { blocks } = options;

	return function CmsEntryEditor(props) {
		return (
			<ClientOnly>
				{() => <LatestEntryEditor {...props} config={config} blocks={blocks} />}
			</ClientOnly>
		);
	};
}
