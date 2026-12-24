import { Copy, Plus } from "lucide-react";
import { type ReactNode, use } from "react";

import { FormContext } from "./field-control.tsx";
import { Button } from "./ui/button.tsx";
import { Text } from "./ui/text.tsx";

/** Shown instead of the translated fields, for a language the entry is not translated to. */
export function MissingTranslation(props: {
	/** Empty, or as a copy of another translation - also for the sections of the entry. */
	onAdd: (source?: string) => void;
}): ReactNode {
	const { onAdd } = props;
	const { translation } = use(FormContext);

	if (translation == null) {
		return null;
	}

	const { locales, locale, entryLocales } = translation;

	return (
		<div className="cms:flex cms:flex-col cms:items-center cms:gap-4 cms:rounded-lg cms:border cms:border-dashed cms:border-input cms:p-8 cms:text-center">
			<Text>This entry is not translated to {locales[locale]!.label} yet.</Text>
			<div className="cms:flex cms:flex-wrap cms:justify-center cms:gap-2">
				<Button
					intent="outline"
					onPress={() => {
						onAdd();
					}}
				>
					<Plus aria-hidden={true} />
					Add translation
				</Button>
				{entryLocales.map((source) => (
					<Button
						key={source}
						intent="outline"
						onPress={() => {
							onAdd(source);
						}}
					>
						<Copy aria-hidden={true} />
						Copy from {locales[source]!.label}
					</Button>
				))}
			</div>
		</div>
	);
}
