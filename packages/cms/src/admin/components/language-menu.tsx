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
import { getPathLocale } from "../../schema/translations.ts";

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

	const { locales, locale, entryLocales, onSelectLocale } = translation;
	const { label } = locales[locale]!;
	const invalid = new Set(showIssues ? [...issues.keys()].map((path) => getPathLocale(path)) : []);
	const hasOtherIssues = Object.keys(locales).some((name) => name !== locale && invalid.has(name));

	return (
		<Menu>
			<MenuTrigger
				aria-label={`Language: ${label}${hasOtherIssues ? ", other languages need fixing" : ""}`}
				className={buttonStyles({ intent: "outline" })}
			>
				<Globe aria-hidden={true} />
				{label}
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
					{Object.entries(locales).map(([name, option]) => {
						const description = invalid.has(name)
							? "Needs fixing"
							: !entryLocales.includes(name)
								? "Not translated"
								: undefined;

						return (
							<MenuItem key={name} id={name} textValue={option.label}>
								<MenuLabel>{option.label}</MenuLabel>
								{description != null && <MenuDescription>{description}</MenuDescription>}
							</MenuItem>
						);
					})}
				</MenuSection>
				{/* Without any translation, the entry would not be shown anywhere. */}
				{entryLocales.length > 1 && entryLocales.includes(locale) && (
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
