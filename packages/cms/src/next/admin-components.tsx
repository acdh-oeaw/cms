"use client";

/** The boundary between the pages of the admin ui, which run on the server, and what is hydrated in the browser. */

import { usePathname } from "next/navigation.js";
import { type ReactNode, useSyncExternalStore } from "react";

import {
	AdminNavigation as BaseAdminNavigation,
	type AdminNavigationProps,
} from "../admin/components/admin-navigation.tsx";
import type { BlockEditors } from "../admin/components/block-editor.tsx";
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
 * Creates the editor for the app's config, which is not serialisable, so the app must import it in a module with
 * `"use client"`.
 */
export function createEntryEditor(
	config: Config,
	options: {
		/** Components for custom blocks, and sections, by name, see `BlockEditorComponents`. */
		blockEditors?: BlockEditors;
	} = {},
): (props: Omit<EntryEditorProps, "blockEditors" | "config">) => ReactNode {
	const { blockEditors } = options;

	return function CmsEntryEditor(props) {
		return (
			<ClientOnly>
				{() => <EntryEditor {...props} config={config} blockEditors={blockEditors} />}
			</ClientOnly>
		);
	};
}
