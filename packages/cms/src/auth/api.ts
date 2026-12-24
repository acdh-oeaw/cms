import type { Cms } from "../cms.ts";
import { getLogger } from "../logger.ts";
import { type RequestContext, redirect } from "../request.ts";
import { getSafeReturnTo } from "./return-to.ts";
import { createRandomToken } from "./sealed.ts";
import { callbackPath } from "./sessions.ts";

/** Starts signing in: remembers state and pkce verifier in a short-lived cookie, and redirects to the provider. */
export async function login(cms: Cms, context: RequestContext): Promise<Response> {
	const { provider, setOAuthState } = cms.getAuth();

	const state = createRandomToken();
	const codeVerifier = createRandomToken();
	const returnTo = getSafeReturnTo(context.url.searchParams.get("returnTo"));

	await setOAuthState(context.cookies, { state, codeVerifier, returnTo });

	const url = await provider.createAuthorizationUrl({
		state,
		codeVerifier,
		redirectUri: new URL(callbackPath, cms.baseUrl).href,
	});

	return redirect(url.href);
}

function fail(error: "denied" | "failed" | "forbidden"): Response {
	return redirect(`/admin/login?error=${error}`);
}

export async function handleCallback(cms: Cms, context: RequestContext): Promise<Response> {
	const { provider, authorizer, setSession, takeOAuthState } = cms.getAuth();

	const saved = await takeOAuthState(context.cookies);
	const state = context.url.searchParams.get("state");

	/** A missing or mismatched state means this callback was not started by this browser - e.g. a forged link. */
	if (saved == null || state == null || state !== saved.state) {
		return fail("failed");
	}

	if (context.url.searchParams.get("error") === "access_denied") {
		return fail("denied");
	}

	try {
		const identity = await provider.handleCallback({
			url: context.url,
			codeVerifier: saved.codeVerifier,
			redirectUri: new URL(callbackPath, cms.baseUrl).href,
		});

		if ((await authorizer.authorize(identity)) == null) {
			return fail("forbidden");
		}

		await setSession(context.cookies, { identity });

		return redirect(saved.returnTo);
	} catch (error) {
		getLogger(cms, context).error("Sign-in failed.", error);

		return fail("failed");
	}
}

/** A `POST`, so that a link or an image elsewhere cannot sign users out. */
export function logout(cms: Cms, context: RequestContext): Response {
	cms.getAuth().clearSession(context.cookies);

	return redirect("/admin/login");
}
