import type { EditorTarget } from "../editor/client.ts";
import type { EntryEditorOptions } from "../editor/entry-editor.ts";
import type { EntrySummary, ReferenceOption, ReviewSummary, UsageSummary } from "../summaries.ts";
import type { Revision } from "../storage/types.ts";
import type { EntryTarget } from "../target.ts";
import type { Brand } from "./shared/options.ts";

/** What the pages of the admin ui show, independent of the components which do so. Everything is serialisable. */

/** What to call a page. The labels are from the config, or, for media, the file name. */
export type PageTitle =
	{ page: "content" | "new-entry"; label: string } | { page: "dashboard" | "login" | "media" };

export type SignInError = "denied" | "failed" | "forbidden";

export interface LoginProps {
	brand: Brand;
	/** Where to start signing in. */
	href: string;
	providerLabel: string;
	error?: SignInError;
}

export interface DashboardProps {
	collections: ReadonlyArray<{ name: string; href: string; label: string; count: number }>;
	singletons: ReadonlyArray<{ name: string; label: string }>;
	drafts: ReadonlyArray<{
		target: EntryTarget;
		/** For changes to the draft from the list, e.g. with `createEntryClient()`. */
		revision: Revision;
		href: string;
		label: string;
		/** The label of the collection. `undefined` for singletons. */
		section?: string;
		/** Set when a review was requested. */
		review?: ReviewSummary;
	}>;
	/** The home page of the site, with drafts. */
	previewUrl: string;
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

export type { EditorTarget, EntrySummary, ReferenceOption, ReviewSummary, UsageSummary };
