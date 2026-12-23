import * as v from "valibot";

import { type UploadToken, UploadTokenSchema } from "../media/service.ts";
import type { CookieOptions, CookieStore } from "../request.ts";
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

export interface Auth {
	readonly provider: AuthProvider;
	readonly authorizer: Authorizer;
	/** For uploads through the server, see `MediaService`. */
	readonly uploadTokens: SealedCodec<UploadToken>;
	/** The signed-in user, with their current role. Signs out users who have lost access since they signed in. */
	getSession: (cookies: CookieStore) => Promise<Session | undefined>;
	setSession: (cookies: CookieStore, session: SessionCookie) => Promise<void>;
	clearSession: (cookies: CookieStore) => void;
	setOAuthState: (cookies: CookieStore, state: OAuthState) => Promise<void>;
	/** Reads and removes the state, which is only valid for one callback. */
	takeOAuthState: (cookies: CookieStore) => Promise<OAuthState | undefined>;
}

export function createAuth(
	options: AuthOptions,
	params: {
		/** The site's public url. */
		baseUrl: string;
		isDevelopment: boolean;
	},
): Auth {
	const { provider, authorizer, secret } = options;

	/** Not that of the request, which depends on the proxy's forwarded headers. */
	const secure = new URL(params.baseUrl).protocol === "https:";

	function getCookieOptions(maxAge: number, path = "/"): CookieOptions {
		return { httpOnly: true, maxAge, path, sameSite: "lax", secure };
	}

	if (
		!params.isDevelopment &&
		(provider.developmentOnly === true || authorizer.developmentOnly === true)
	) {
		throw new Error(
			"The configured auth provider or authorizer lets anyone in, and is therefore only available in development.",
		);
	}

	const sessions = createSealedCodec({ secret, purpose: "session", schema: SessionCookieSchema });
	const oauthStates = createSealedCodec({
		secret,
		purpose: "oauth-state",
		schema: OAuthStateSchema,
	});
	const uploadTokens = createSealedCodec({ secret, purpose: "upload", schema: UploadTokenSchema });

	function clearSession(cookies: CookieStore): void {
		cookies.delete(sessionCookie, getCookieOptions(0));
	}

	return {
		provider,
		authorizer,
		uploadTokens,

		async getSession(cookies) {
			const value = cookies.get(sessionCookie);
			const cookie = value != null ? await sessions.unseal(value) : undefined;

			if (cookie == null) {
				return undefined;
			}

			const role = await authorizer.authorize(cookie.identity);

			if (role == null) {
				clearSession(cookies);

				return undefined;
			}

			return { ...cookie, role };
		},

		async setSession(cookies, session) {
			const value = await sessions.seal(session, { maxAge: sessionMaxAge });

			cookies.set(sessionCookie, value, getCookieOptions(sessionMaxAge));
		},

		clearSession,

		async setOAuthState(cookies, state) {
			const value = await oauthStates.seal(state, { maxAge: oauthStateMaxAge });

			cookies.set(oauthStateCookie, value, getCookieOptions(oauthStateMaxAge, oauthStatePath));
		},

		async takeOAuthState(cookies) {
			const value = cookies.get(oauthStateCookie);

			cookies.delete(oauthStateCookie, getCookieOptions(0, oauthStatePath));

			return value != null ? oauthStates.unseal(value) : undefined;
		},
	};
}
