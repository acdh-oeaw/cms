import { AlertCircle, ChevronDown, Globe, Trash2 } from "lucide-react";
import { type ReactNode, use } from "react";

import { FormContext } from "./field-control.tsx";
import { buttonStyles } from "./ui/button.tsx";
import {
	Menu,
	MenuContent,
	MenuDescription,
	MenuItem,
	MenuLabel,
	MenuSection,
	MenuTrigger,
} from "./ui/menu.tsx";
import { getEditorLanguages } from "../../editor/languages.ts";
import {
	getLanguageMenuLabel,
	getTranslationProgress,
	languageStatusLabels,
} from "../shared/messages.ts";

/** Keys are unique in the whole menu. Names of locales have no colon. */
function getCompareKey(locale: string): string {
	return `compare:${locale}`;
}

/** Switches the language of the whole form. In the sticky header, so that it is in reach of all sections of a page. */
export function LanguageMenu(props: {
	/** Asks for confirmation, since what was entered is lost. */
	onRemove: () => void;
}): ReactNode {
	const { onRemove } = props;
	const { issues, showIssues, translation } = use(FormContext);

	if (translation == null) {
		return null;
	}

	const { locales, locale, entryLocales, compareLocale, onSelectLocale, onCompare } = translation;
	const languages = getEditorLanguages({ entryLocales, issues, locale, showIssues }, locales);
	const { hasOtherIssues, others } = languages;
	const { label } = languages.selected;
	const progress = getTranslationProgress(languages);

	return (
		<Menu>
			<MenuTrigger
				aria-label={getLanguageMenuLabel(languages)}
				className={buttonStyles({ intent: "outline" })}
			>
				<Globe aria-hidden={true} />
				{label}
				{progress != null && <span className="cms:text-muted-fg">{progress}</span>}
				{hasOtherIssues && (
					<AlertCircle aria-hidden={true} className="cms:text-danger-subtle-fg!" />
				)}
				<ChevronDown aria-hidden={true} />
			</MenuTrigger>
			<MenuContent
				placement="bottom end"
				onAction={(key) => {
					if (key === "remove") {
						onRemove();
					}
				}}
			>
				<MenuSection
					aria-label="Languages"
					selectionMode="single"
					disallowEmptySelection={true}
					selectedKeys={[locale]}
					onSelectionChange={(keys) => {
						const [key] = keys === "all" ? [] : keys;

						if (key != null) {
							onSelectLocale(String(key));
						}
					}}
				>
					{languages.items.map((item) => (
						<MenuItem key={item.id} id={item.id} textValue={item.label}>
							<MenuLabel>{item.label}</MenuLabel>
							{item.status != null && (
								<MenuDescription>{languageStatusLabels[item.status]}</MenuDescription>
							)}
						</MenuItem>
					))}
				</MenuSection>
				{others.length > 0 && (
					<MenuSection
						label="Compare with"
						selectionMode="single"
						selectedKeys={compareLocale != null ? [getCompareKey(compareLocale)] : []}
						onSelectionChange={(keys) => {
							onCompare(others.find(({ id }) => keys === "all" || keys.has(getCompareKey(id)))?.id);
						}}
					>
						{others.map((option) => (
							<MenuItem
								key={option.id}
								id={getCompareKey(option.id)}
								textValue={`Compare with ${option.label}`}
							>
								{/* Aligned with the languages above, where a check mark takes up this space. */}
								<MenuLabel className={compareLocale == null ? "cms:ps-7 cms:sm:ps-5.5" : undefined}>
									{option.label}
								</MenuLabel>
							</MenuItem>
						))}
					</MenuSection>
				)}
				{languages.canRemove && (
					<MenuSection aria-label="Actions">
						<MenuItem id="remove" textValue={`Remove ${label} translation`} intent="danger">
							<Trash2 aria-hidden={true} />
							<MenuLabel>Remove {label} translation</MenuLabel>
						</MenuItem>
					</MenuSection>
				)}
			</MenuContent>
		</Menu>
	);
}
