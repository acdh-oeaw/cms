import type { APIContext, AstroCookieSetOptions } from "astro";
import * as v from "valibot";

import { type UploadToken, UploadTokenSchema } from "../media/service.ts";
import { type SealedCodec, createSealedCodec } from "./sealed.ts";
import type { AuthProvider, Authorizer, Role } from "./types.ts";

const IdentitySchema = v.object({
	provider: v.string(),
	id: v.string(),
	login: v.string(),
	name: v.string(),
	email: v.string(),
	avatarUrl: v.optional(v.string()),
});

/** Only who signed in - what they may do is decided on every request, see `Authorizer`. */
const SessionCookieSchema = v.object({ identity: IdentitySchema });

type SessionCookie = v.InferOutput<typeof SessionCookieSchema>;

export interface Session extends SessionCookie {
	role: Role;
}

/** Publishing - and deleting published entries - changes the website, which contributors may not. */
export function canPublish(session: Session | undefined): boolean {
	return session?.role === "editor";
}

const OAuthStateSchema = v.object({
	state: v.string(),
	codeVerifier: v.string(),
	returnTo: v.string(),
});

export type OAuthState = v.InferOutput<typeof OAuthStateSchema>;

/** Sessions are not renewed: users sign in again after a working day. */
const sessionMaxAge = 12 * 60 * 60;
const oauthStateMaxAge = 10 * 60;

const sessionCookie = "cms_session";
const oauthStateCookie = "cms_oauth_state";

/** Scoped to the auth routes, which are the only ones that need it. */
const oauthStatePath = "/api/cms/auth";

export const callbackPath = "/api/cms/auth/callback";

export interface AuthOptions {
	/** How users sign in. */
	provider: AuthProvider;
	/** What signed-in users may do. */
	authorizer: Authorizer;
	/** Encrypts cookies, at least 32 characters. Changing it signs everyone out. */
	secret: string;
}

type CookieContext = Pick<APIContext, "cookies" | "site">;

export interface Auth {
	readonly provider: AuthProvider;
	readonly authorizer: Authorizer;
	/** For uploads through the server, see `MediaService`. */
	readonly uploadTokens: SealedCodec<UploadToken>;
	/** The signed-in user, with their current role. Signs out users who have lost access since they signed in. */
	getSession: (context: CookieContext) => Promise<Session | undefined>;
	setSession: (context: CookieContext, session: SessionCookie) => Promise<void>;
	clearSession: (context: CookieContext) => void;
	setOAuthState: (context: CookieContext, state: OAuthState) => Promise<void>;
	/** Reads and removes the state, which is only valid for one callback. */
	takeOAuthState: (context: CookieContext) => Promise<OAuthState | undefined>;
}

/** Secure if the site is served over https - not the request url, which depends on the proxy's forwarded headers. */
function getCookieOptions(
	context: Pick<APIContext, "site">,
	maxAge: number,
	path = "/",
): AstroCookieSetOptions {
	return {
		httpOnly: true,
		maxAge,
		path,
		sameSite: "lax",
		secure: context.site?.protocol === "https:",
	};
}

export function createAuth(options: AuthOptions, params: { isDevelopment: boolean }): Auth {
	const { provider, authorizer, secret } = options;

	if (
		!params.isDevelopment &&
		(provider.developmentOnly === true || authorizer.developmentOnly === true)
	) {
		throw new Error(
			"The configured auth provider or authorizer lets anyone in, and is therefore only available in `astro dev`.",
		);
	}

	const sessions = createSealedCodec({ secret, purpose: "session", schema: SessionCookieSchema });
	const oauthStates = createSealedCodec({
		secret,
		purpose: "oauth-state",
		schema: OAuthStateSchema,
	});
	const uploadTokens = createSealedCodec({ secret, purpose: "upload", schema: UploadTokenSchema });

	function clearSession(context: CookieContext): void {
		context.cookies.delete(sessionCookie, getCookieOptions(context, 0));
	}

	return {
		provider,
		authorizer,
		uploadTokens,

		async getSession(context) {
			const value = context.cookies.get(sessionCookie)?.value;
			const cookie = value != null ? await sessions.unseal(value) : undefined;

			if (cookie == null) {
				return undefined;
			}

			const role = await authorizer.authorize(cookie.identity);

			if (role == null) {
				clearSession(context);

				return undefined;
			}

			return { ...cookie, role };
		},

		async setSession(context, session) {
			const value = await sessions.seal(session, { maxAge: sessionMaxAge });

			context.cookies.set(sessionCookie, value, getCookieOptions(context, sessionMaxAge));
		},

		clearSession,

		async setOAuthState(context, state) {
			const value = await oauthStates.seal(state, { maxAge: oauthStateMaxAge });

			context.cookies.set(
				oauthStateCookie,
				value,
				getCookieOptions(context, oauthStateMaxAge, oauthStatePath),
			);
		},

		async takeOAuthState(context) {
			const value = context.cookies.get(oauthStateCookie)?.value;

			context.cookies.delete(oauthStateCookie, getCookieOptions(context, 0, oauthStatePath));

			return value != null ? oauthStates.unseal(value) : undefined;
		},
	};
}
