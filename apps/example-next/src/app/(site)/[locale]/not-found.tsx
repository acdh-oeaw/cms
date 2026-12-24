import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

export default async function NotFoundPage(): Promise<ReactNode> {
	const t = await getTranslations("NotFoundPage");

	return (
		<>
			<h1>{t("title")}</h1>
			<p>{t("text")}</p>
		</>
	);
}
