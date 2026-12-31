"use client";

import { useBlockForm } from "@acdh-oeaw/cms/react";
import type { ReactNode } from "react";

import styles from "./button-preview.module.css";
import type { button } from "./config.ts";

/** Shows buttons in the text like on the site. */
export function ButtonPreview(): ReactNode {
	const { value } = useBlockForm<typeof button>();

	return (
		<span className={styles.button}>
			{value.label != null && value.label !== "" ? value.label : "Button"}
		</span>
	);
}
