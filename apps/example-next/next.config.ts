import { withCms } from "@acdh-oeaw/cms/next/config";

export default withCms({
	partialPrefetching: true,
	/** All pages are below `/en` or `/de`. Only considers the first language of the browser. */
	redirects() {
		return [
			{
				source: "/",
				has: [{ type: "header", key: "accept-language", value: "de.*" }],
				destination: "/de",
				permanent: false,
			},
			{ source: "/", destination: "/en", permanent: false },
		];
	},
});
