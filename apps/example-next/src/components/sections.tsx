import type { InferEntry } from "@acdh-oeaw/cms/schema";
import type { ReactNode } from "react";

import type { config } from "../cms/config.ts";
import { Content, ImageHotspots } from "./content.tsx";

interface SectionsProps {
	sections: InferEntry<(typeof config)["collections"]["pages"]>["sections"];
}

/* Links have no ids, and are never reordered in the browser. */
/* oxlint-disable react/no-array-index-key */

export function Sections(props: SectionsProps): ReactNode {
	const { sections } = props;

	return sections.map((section) => {
		switch (section.type) {
			case "text": {
				return (
					<section key={section.id}>
						{section.data.title != null && <h2>{section.data.title}</h2>}
						<Content value={section.data.content} />
					</section>
				);
			}

			case "links": {
				return (
					<ul key={section.id}>
						{section.data.links.map((link, linkIndex) => (
							<li key={linkIndex}>
								<a href={link.href}>{link.label}</a>
							</li>
						))}
					</ul>
				);
			}

			case "imageHotspots": {
				return <ImageHotspots key={section.id} {...section.data} />;
			}
		}
	});
}
