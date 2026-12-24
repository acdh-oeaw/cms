import { withCms } from "@acdh-oeaw/cms/next/config";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

export default withCms(withNextIntl({ partialPrefetching: true }));
