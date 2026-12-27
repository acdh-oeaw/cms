import type { EditorTarget } from "../editor/client.ts";
import type { EntryEditorOptions } from "../editor/use-entry-editor.ts";
import type { EntrySummary, ReferenceOption, UsageSummary } from "../summaries.ts";
import type { Brand } from "./options.ts";

/** What the pages of the admin ui show, independent of the components which do so. Everything is serialisable. */

export interface LoginProps {
	brand: Brand;
	/** Where to start signing in. */
	href: string;
	providerLabel: string;
	error?: string;
}

export interface DashboardProps {
	collections: ReadonlyArray<{ name: string; href: string; label: string; count: number }>;
	singletons: ReadonlyArray<{ name: string; label: string }>;
	drafts: ReadonlyArray<{
		href: string;
		label: string;
		section: string;
		/** Set when the draft is ready for review. */
		review?: { requestedBy: string; requestedAt: string };
	}>;
}

export interface CollectionProps {
	name: string;
	label: string;
	entries: ReadonlyArray<EntrySummary>;
	/** Empty for collections without translated fields. */
	languages: ReadonlyArray<{ id: string; label: string; isSelected: boolean }>;
}

/** The config is not serialisable, so it is up to the framework to import it in the browser. */
export type EditorProps = Omit<EntryEditorOptions, "config">;

export interface MediaLibraryProps {
	description: string;
	media: ReadonlyArray<ReferenceOption>;
}

export interface MediaDetailsProps {
	contentType: string;
	/** Of the file as uploaded. */
	fileUrl: string;
	/** Only for images. */
	imageUrl?: string;
	/** Of the image in pixels, if known, to reserve space for it while it loads. */
	width?: number;
	height?: number;
	usages: ReadonlyArray<UsageSummary>;
}

export interface MediaEntryProps {
	details: MediaDetailsProps;
	editor: EditorProps;
}

export type { EditorTarget, EntrySummary, ReferenceOption, UsageSummary };
