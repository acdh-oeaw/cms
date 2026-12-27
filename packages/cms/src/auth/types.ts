import type { Author } from "../storage/types.ts";

/** Who signed in. Used as commit author, so `name` and `email` must always be set. */
export interface Identity {
	provider: string;
	/** Stable id at the provider - unlike e.g. a github login, which can be renamed. */
	id: string;
	login: string;
	name: string;
	email: string;
	avatarUrl?: string;
}

/** Contributors save and discard drafts, and upload media. Editors also publish, and delete published entries. */
export type Role = "contributor" | "editor";

/**
 * Who changes content: a signed-in user, i.e. a `Session`, or trusted code of the app, e.g. a script, with the role
 * `system`, which may do everything. The identity is the author of the change.
 */
export interface Actor {
	role: Role | "system";
	identity: Pick<Identity, "email" | "name">;
}

export function getAuthor(actor: Actor): Author {
	return { name: actor.identity.name, email: actor.identity.email };
}

/** Publishing - and deleting published entries - changes the website, which contributors may not. */
export function canPublish(actor: Pick<Actor, "role"> | undefined): boolean {
	return actor?.role === "editor" || actor?.role === "system";
}

/**
 * Signs users in via a redirect flow, e.g. oauth: the user is redirected to `createAuthorizationUrl()`, and returns to
 * `redirectUri`, where `handleCallback()` exchanges the callback parameters for the user's identity.
 */
export interface AuthProvider {
	readonly id: string;
	/** Shown on the sign-in button, e.g. "GitHub". */
	readonly label: string;
	/** Refused outside of development, e.g. because it signs in anyone. */
	readonly developmentOnly?: boolean;
	createAuthorizationUrl: (params: {
		state: string;
		codeVerifier: string;
		redirectUri: string;
	}) => Promise<URL>;
	handleCallback: (params: {
		url: URL;
		codeVerifier: string;
		redirectUri: string;
	}) => Promise<Identity>;
}

/**
 * Decides what a signed-in user may do, separately from how they signed in. `null` denies access. Asked on every
 * request, not only at sign-in, so that a changed role - or revoked access - takes effect without signing out.
 */
export interface Authorizer {
	/** Refused outside of development, e.g. because it lets anyone in. */
	readonly developmentOnly?: boolean;
	authorize: (identity: Identity) => Promise<Role | null>;
}
