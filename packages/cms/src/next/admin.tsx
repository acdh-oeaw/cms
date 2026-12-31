import { notFound, redirect } from "next/navigation.js";
import { type ComponentType, type ReactNode, Suspense } from "react";

import "../admin/styles/admin.css";
import { PageHeader, PageLoader } from "../admin/components/public.ts";
import { getFileCount, getPageTitle } from "../admin/shared/messages.ts";
import { getNavigation } from "../admin/navigation.ts";
import type { Brand, NavigationLink } from "../admin/shared/options.ts";
import {
	type PageResult,
	loadCollection,
	loadDashboard,
	loadEntry,
	loadLogin,
	loadMediaEntry,
	loadMediaLibrary,
	loadNewEntry,
	loadSingleton,
} from "../admin/pages.ts";
import type { EditorProps } from "../admin/page-props.ts";
import {
	CollectionView,
	DashboardView,
	LoginView,
	MediaDetails,
	MediaGrid,
	MediaUploader,
} from "../admin/views/public.ts";
import type { Session } from "../auth/sessions.ts";
import type { Cms } from "../cms.ts";
import { AdminNavigation } from "./admin-components.tsx";
import { getSession } from "./session.ts";

export type { Brand, NavigationLink } from "../admin/shared/options.ts";

export interface AdminOptions {
	brand?: Brand;
	/** Further links for the navigation of the admin ui. */
	navigation?: ReadonlyArray<NavigationLink>;
}

const defaultBrand: Brand = { name: "CMS" };

export interface AdminLayoutProps {
	children: ReactNode;
}

/**
 * Creates the root layout for `/admin`, which also is the shell for pages of the app itself. The site needs a root layout
 * of its own, in another route group, since their styles must not mix.
 */
export function createAdminLayout(
	cms: Cms,
	options: AdminOptions = {},
): (props: AdminLayoutProps) => ReactNode {
	const { brand = defaultBrand, navigation: links = [] } = options;

	async function AdminShell(props: AdminLayoutProps): Promise<ReactNode> {
		const { children } = props;

		const session = await getSession(cms);

		if (session == null) {
			return (
				<main className="cms:min-h-dvh cms:w-full cms:bg-muted cms:px-4 cms:py-8 cms:sm:px-6">
					{children}
				</main>
			);
		}

		return (
			<div className="cms:flex cms:min-h-dvh cms:flex-col cms:md:flex-row">
				<AdminNavigation
					{...getNavigation(cms, { brand, links, userName: session.identity.name })}
				/>
				<main className="cms:w-full cms:min-w-0 cms:flex-1 cms:px-4 cms:py-8 cms:sm:px-6 cms:lg:px-10">
					<div className="cms:mx-auto cms:max-w-5xl cms:has-[[data-entry-layout=side]]:max-w-7xl">
						{children}
					</div>
				</main>
			</div>
		);
	}

	return function AdminLayout(props) {
		return (
			<html lang="en-GB">
				<head>
					<meta name="robots" content="noindex, nofollow" />
					<meta name="color-scheme" content="light" />
					{brand.icon != null && <link rel="icon" href={brand.icon} />}
				</head>
				<body>
					{/* Pages depend on the session, so nothing but the document can be prerendered. */}
					<Suspense>
						<AdminShell>{props.children}</AdminShell>
					</Suspense>
				</body>
			</html>
		);
	};
}

export interface AdminPageProps {
	params: Promise<{ path?: Array<string> }>;
	searchParams: Promise<Record<string, Array<string> | string | undefined>>;
}

/** Creates the page `app/(admin)/admin/[[...path]]/page.tsx`, which renders all pages of the admin ui. */
export function createAdminPage(
	cms: Cms,
	options: AdminOptions & {
		/** Created with `createEntryEditor()`, in a module with `"use client"`. */
		EntryEditor: ComponentType<EditorProps>;
	},
): (props: AdminPageProps) => ReactNode {
	const { brand = defaultBrand, EntryEditor } = options;

	async function render<TProps>(
		result: PageResult<TProps> | Promise<PageResult<TProps>>,
		view: (props: TProps, title: string) => ReactNode,
	): Promise<ReactNode> {
		const page = await result;

		if (page.type === "not-found") {
			notFound();
		}

		if (page.type === "redirect") {
			redirect(page.location);
		}

		const title = getPageTitle(page.title);

		return (
			<>
				<title>{`${title} | ${brand.name}`}</title>
				{view(page.props, title)}
			</>
		);
	}

	async function renderPage(
		path: ReadonlyArray<string>,
		session: Session | undefined,
		searchParams: AdminPageProps["searchParams"],
	): Promise<ReactNode> {
		const [section, name, ...rest] = path;
		const editor = (props: EditorProps): ReactNode => <EntryEditor {...props} />;

		if (section == null) {
			return render(loadDashboard(cms, session), (props) => <DashboardView {...props} />);
		}

		if (section === "media" && rest.length === 0) {
			return name == null
				? render(loadMediaLibrary(cms, session), (props, title) => (
						<>
							<PageHeader title={title} description={getFileCount(props.media.length)} />
							<MediaUploader />
							<MediaGrid media={props.media} />
						</>
					))
				: render(loadMediaEntry(cms, session, { id: name }), (props) => (
						<>
							<MediaDetails {...props.details} />
							<EntryEditor {...props.editor} />
						</>
					));
		}

		if (section === "singletons" && name != null && rest.length === 0) {
			return render(loadSingleton(cms, session, { singleton: name }), editor);
		}

		if (section === "collections" && name != null) {
			if (rest.length === 0) {
				const { locale } = await searchParams;

				return render(
					loadCollection(cms, session, {
						collection: name,
						locale: typeof locale === "string" ? locale : null,
					}),
					(props) => <CollectionView {...props} />,
				);
			}

			if (rest.length === 1 && rest[0] === "new") {
				return render(loadNewEntry(cms, session, { collection: name }), editor);
			}

			if (rest.length === 2 && rest[0] === "entries") {
				return render(loadEntry(cms, session, { collection: name, id: rest[1]! }), editor);
			}
		}

		notFound();
	}

	async function AdminPageContent(props: AdminPageProps): Promise<ReactNode> {
		const path = ((await props.params).path ?? []).map(decodeURIComponent);
		const session = await getSession(cms);

		if (path.length === 1 && path[0] === "login") {
			const searchParams = new URLSearchParams();

			for (const [key, value] of Object.entries(await props.searchParams)) {
				if (typeof value === "string") {
					searchParams.set(key, value);
				}
			}

			return render(loadLogin(cms, session, { brand, searchParams }), (view) => (
				<LoginView {...view} />
			));
		}

		return renderPage(path, session, props.searchParams);
	}

	return function AdminPage(props) {
		return (
			<Suspense fallback={<PageLoader />}>
				<AdminPageContent {...props} />
			</Suspense>
		);
	};
}
