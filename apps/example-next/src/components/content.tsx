import { RichText } from "@acdh-oeaw/cms/components/rich-text";
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import type { ReactNode } from "react";

import { CmsImage } from "../cms/content.ts";

function Callout(props: { tone: "info" | "warning"; text: string }): ReactNode {
	const { tone, text } = props;

	return (
		<aside>
			<strong>{tone === "warning" ? "Important" : "Note"}:</strong> {text}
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
