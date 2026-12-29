import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

import { Avatar } from "./ui/avatar.tsx";
import { buttonStyles } from "./ui/button.tsx";
import { Link } from "./ui/link.tsx";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarProvider,
	SidebarSection,
	SidebarTrigger,
} from "./ui/sidebar.tsx";
import { navigationIcons } from "./navigation-icons.ts";
import { getInitials, getNavigationLabel, navigationSections } from "../shared/messages.ts";
import type { Brand, Navigation } from "../shared/options.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip.tsx";

export interface AdminNavigationProps extends Navigation {
	/** The `href` of the item for the current page, which may be a parent page of it. */
	currentRoute: string | null;
}

function BrandLink(props: { brand: Brand }): ReactNode {
	const { brand } = props;

	return (
		<Link href="/admin" className="cms:flex cms:items-center cms:gap-2 cms:rounded-sm cms:text-fg">
			{brand.logo != null && <img src={brand.logo} alt="" className="cms:block-6 cms:inline-6" />}
			<span className="cms:font-semibold">{brand.name}</span>
		</Link>
	);
}

/**
 * The navigation sidebar: a permanent side panel on wide viewports, and a sheet opened from a top bar on narrow ones.
 *
 * On the server, and right after hydration, it renders the wide layout - which css hides on narrow viewports - so the
 * links are there before javascript has loaded.
 */
export function AdminNavigation(props: AdminNavigationProps): ReactNode {
	const { brand, sections, currentRoute, userName } = props;

	return (
		<I18nProvider locale="en-GB">
			<SidebarProvider className="cms:sticky cms:inset-bs-0 cms:z-30 cms:flex-col cms:md:@container-normal cms:md:static cms:md:shrink-0 cms:md:inline-auto">
				<header className="cms:flex cms:items-center cms:gap-2 cms:border-be cms:border-border cms:bg-navbar cms:px-2 cms:block-14 cms:md:hidden">
					<SidebarTrigger aria-label="Open navigation" />
					<BrandLink brand={brand} />
				</header>
				<Sidebar role="navigation" aria-label="CMS">
					<SidebarHeader>
						<BrandLink brand={brand} />
					</SidebarHeader>
					<SidebarContent>
						{sections.map((section) => (
							<SidebarSection
								key={section.id}
								className="cms:py-2"
								{...(navigationSections[section.id] != null
									? { label: navigationSections[section.id] }
									: {})}
							>
								{section.items.map((item) => {
									const Icon = navigationIcons[item.icon];

									return (
										<SidebarItem
											key={item.href}
											href={item.href}
											isCurrent={item.href === currentRoute}
										>
											<Icon aria-hidden={true} />
											<SidebarLabel>{getNavigationLabel(item)}</SidebarLabel>
										</SidebarItem>
									);
								})}
							</SidebarSection>
						))}
					</SidebarContent>
					<SidebarFooter className="cms:justify-between cms:gap-2 cms:border-bs cms:border-sidebar-border">
						<div className="cms:flex cms:items-center cms:gap-2 cms:min-inline-0">
							{userName != null && <Avatar size="sm" initials={getInitials(userName)} />}
							<span className="cms:truncate cms:text-sm">{userName}</span>
						</div>
						<form method="post" action="/api/cms/auth/logout">
							<Tooltip>
								<TooltipTrigger
									type="submit"
									aria-label="Sign out"
									className={buttonStyles({ intent: "plain", size: "sq-sm" })}
								>
									<LogOut aria-hidden={true} />
								</TooltipTrigger>
								<TooltipContent>Sign out</TooltipContent>
							</Tooltip>
						</form>
					</SidebarFooter>
				</Sidebar>
			</SidebarProvider>
		</I18nProvider>
	);
}
