import { AlertCircle, Copy, Plus, Trash2 } from "lucide-react";
import { type ReactNode, use } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components/Tabs";

import { FieldsControl, FormContext } from "./field-control.tsx";
import { Button } from "./ui/button.tsx";
import { Text } from "./ui/text.tsx";
import type { Locales } from "../../schema/config.ts";
import type { Fields } from "../../schema/fields.ts";
import { getPathLocale } from "../../schema/translations.ts";

export type Translations = Readonly<Record<string, unknown>>;

/** Edits the translated fields of an entry, one locale at a time. */
export function TranslationsControl(props: {
	locales: Locales;
	fields: Fields;
	value: Translations;
	onChange: (value: Translations) => void;
	/** Empty, or as a copy of another translation - also for the sections of the entry. */
	onAdd: (locale: string, source?: string) => void;
	selectedLocale: string;
	onSelectLocale: (locale: string) => void;
	/** Asks for confirmation, since what was entered is lost. */
	onRemove: (locale: string) => void;
}): ReactNode {
	const { locales, fields, value, onChange, onAdd, selectedLocale, onSelectLocale, onRemove } =
		props;
	const { issues, showIssues } = use(FormContext);

	const translated = Object.keys(locales).filter((locale) => value[locale] != null);

	return (
		<Tabs
			selectedKey={selectedLocale}
			onSelectionChange={(key) => {
				onSelectLocale(String(key));
			}}
			className="flex flex-col gap-6"
		>
			<TabList aria-label="Languages" className="flex flex-wrap gap-1 border-be border-border">
				{Object.entries(locales).map(([locale, { label }]) => {
					const isMissing = value[locale] == null;
					const hasIssues =
						showIssues && [...issues.keys()].some((path) => getPathLocale(path) === locale);

					return (
						<Tab
							key={locale}
							id={locale}
							className="-mbe-px flex cursor-default items-center gap-1.5 rounded-t-md border-be-2 border-transparent px-3 py-2 text-sm/6 font-medium text-muted-fg outline-hidden hover:text-fg focus-visible:ring-2 focus-visible:ring-ring selected:border-primary selected:text-fg"
						>
							{label}
							{isMissing && <span className="font-normal text-muted-fg">(not translated)</span>}
							{hasIssues && (
								<AlertCircle
									aria-label="Needs fixing"
									className="text-danger-subtle-fg block-4 inline-4"
								/>
							)}
						</Tab>
					);
				})}
			</TabList>
			{Object.entries(locales).map(([locale, { label }]) => {
				const translation = value[locale];

				return (
					<TabPanel key={locale} id={locale} className="flex flex-col gap-6 outline-hidden">
						{translation == null ? (
							<div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-input p-8 text-center">
								<Text>This entry is not translated to {label} yet.</Text>
								<div className="flex flex-wrap justify-center gap-2">
									<Button
										intent="outline"
										onPress={() => {
											onAdd(locale);
										}}
									>
										<Plus aria-hidden={true} />
										Add translation
									</Button>
									{translated.map((source) => (
										<Button
											key={source}
											intent="outline"
											onPress={() => {
												onAdd(locale, source);
											}}
										>
											<Copy aria-hidden={true} />
											Copy from {locales[source]!.label}
										</Button>
									))}
								</div>
							</div>
						) : (
							<>
								<FieldsControl
									fields={fields}
									path={["translations", locale]}
									value={translation}
									onChange={(next) => {
										onChange({ ...value, [locale]: next });
									}}
								/>
								{/* Without any translation, the entry would not be shown anywhere. */}
								{translated.length > 1 && (
									<Button
										intent="plain"
										size="sm"
										className="self-start"
										onPress={() => {
											onRemove(locale);
										}}
									>
										<Trash2 aria-hidden={true} />
										Remove {label} translation
									</Button>
								)}
							</>
						)}
					</TabPanel>
				);
			})}
		</Tabs>
	);
}
