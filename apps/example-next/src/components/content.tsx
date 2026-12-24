import { RichText } from "@acdh-oeaw/cms/components/rich-text";
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { CmsImage } from "../cms/content.tsx";

async function Callout(props: { tone: "info" | "warning"; text: string }): Promise<ReactNode> {
	const { tone, text } = props;

	const t = await getTranslations("Callout");

	return (
		<aside>
			<strong>{t(tone)}:</strong> {text}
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
