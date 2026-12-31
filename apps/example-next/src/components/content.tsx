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

export function ImageHotspots(props: {
	image: string;
	hotspots: ReadonlyArray<{ label: string; text: string; x: number; y: number }>;
}): ReactNode {
	const { image, hotspots } = props;

	return (
		<figure>
			<div style={{ position: "relative" }}>
				<CmsImage id={image} sizes="45rem" />
				{hotspots.map(({ x, y }, index) => (
					<span
						key={index}
						aria-hidden={true}
						className="button"
						style={{
							position: "absolute",
							insetBlockStart: `${String(y)}%`,
							left: `${String(x)}%`,
							translate: "-50% -50%",
						}}
					>
						{index + 1}
					</span>
				))}
			</div>
			<figcaption>
				<ol>
					{hotspots.map(({ label, text }, index) => (
						<li key={index}>
							<strong>{label}</strong> {text}
						</li>
					))}
				</ol>
			</figcaption>
		</figure>
	);
}

export function Content(props: { value: RichTextDocument }): ReactNode {
	const { value } = props;

	return (
		<RichText
			value={value}
			blocks={{ button: Button, callout: Callout, figure: Figure, imageHotspots: ImageHotspots }}
		/>
	);
}
