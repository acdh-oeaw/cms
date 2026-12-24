import { RichText } from "@acdh-oeaw/cms/components/rich-text";
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import type { ReactNode } from "react";

import { CmsImage } from "../cms/content.tsx";
import { messages } from "../i18n/messages.ts";
import { getLocale } from "../i18n/server.ts";

async function Callout(props: { tone: "info" | "warning"; text: string }): Promise<ReactNode> {
	const { tone, text } = props;

	const t = messages[await getLocale()];

	return (
		<aside>
			<strong>{tone === "warning" ? t.important : t.note}:</strong> {text}
		</aside>
	);
}

function Figure(props: { image: string }): ReactNode {
	const { image } = props;

	return (
		<figure>
			<CmsImage id={image} sizes="45rem" />
		</figure>
	);
}

export function Content(props: { value: RichTextDocument }): ReactNode {
	const { value } = props;

	return <RichText value={value} blocks={{ callout: Callout, figure: Figure }} />;
}
