import type { APIRoute } from "astro";
import { cms } from "virtual:acdh-cms/server";

import { getSafeReturnTo } from "../auth/return-to.ts";
import { createRandomToken } from "../auth/sealed.ts";
import { callbackPath } from "../auth/sessions.ts";

/** Starts signing in: remembers state and pkce verifier in a short-lived cookie, and redirects to the provider. */
export const GET: APIRoute = async (context) => {
	const { provider, setOAuthState } = cms.getAuth();

	const state = createRandomToken();
	const codeVerifier = createRandomToken();
	const returnTo = getSafeReturnTo(context.url.searchParams.get("returnTo"));

	await setOAuthState(context, { state, codeVerifier, returnTo });

	const url = await provider.createAuthorizationUrl({
		state,
		codeVerifier,
		redirectUri: new URL(callbackPath, context.site ?? context.url).href,
	});

	return context.redirect(url.href);
};
