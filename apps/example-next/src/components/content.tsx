import { RichText } from "@acdh-oeaw/cms/components/rich-text";
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { CmsImage } from "../cms/content.tsx";

function Button(props: { label: string; href: string }): ReactNode {
	const { label, href } = props;

	return (
		<a href={href} className="button">
			{label}
		</a>
	);
}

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

	return <RichText value={value} blocks={{ button: Button, callout: Callout, figure: Figure }} />;
}
