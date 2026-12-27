import type { Authorizer, Identity, Role } from "./types.ts";
import type { GitHubClient } from "../github/client.ts";

/** A login, or the stable id at a provider: unlike a login, it stays the same, and never belongs to someone else. */
export type AllowedUser = string | { provider: string; id: string };

/**
 * Grants the listed users their role. Editors win over contributors. Logins are compared case-insensitively, and count for
 * any provider. Prefer ids: a login can be renamed, and then be taken by someone else.
 */
export function createAllowlistAuthorizer(params: {
	editors?: ReadonlyArray<AllowedUser>;
	contributors?: ReadonlyArray<AllowedUser>;
}): Authorizer {
	const { editors = [], contributors = [] } = params;

	function includes(users: ReadonlyArray<AllowedUser>, identity: Identity): boolean {
		return users.some((user) =>
			typeof user === "string"
				? user.toLowerCase() === identity.login.toLowerCase()
				: user.provider === identity.provider && user.id === identity.id,
		);
	}

	return {
		authorize(identity) {
			const role: Role | null = includes(editors, identity)
				? "editor"
				: includes(contributors, identity)
					? "contributor"
					: null;

			return Promise.resolve(role);
		},
	};
}

/** Grants access to everyone who signs in - only for the development auth provider. */
export function createAllowAllAuthorizer(): Authorizer {
	return {
		developmentOnly: true,

		authorize() {
			return Promise.resolve("editor");
		},
	};
}

/**
 * Grants access to github users by their role in the content repository - so access is managed where the content lives:
 * `admin` and `maintain` are editors, `write` contributors. Custom roles count by their base role, except for
 * `maintain`, which is only reported by name - custom roles based on it are contributors. Checked with the server's
 * token. Someone who took over the login of a signed-in user has another id, and gets no access.
 *
 * @see {@link https://docs.github.com/en/rest/collaborators/collaborators#get-repository-permissions-for-a-user}
 */
export function createGitHubRepositoryAuthorizer(client: GitHubClient): Authorizer {
	return {
		async authorize(identity) {
			if (identity.provider !== "github") {
				return null;
			}

			/** `permission` is the legacy base role, which reports `maintain` as `write`, and `triage` as `read`. */
			const response = await client.request<{
				permission: "admin" | "none" | "read" | "write";
				role_name: string;
				user: { id: number } | null;
			}>({
				path: `/collaborators/${encodeURIComponent(identity.login)}/permission`,
			});

			if (response?.user == null || String(response.user.id) !== identity.id) {
				return null;
			}

			if (response.permission === "admin" || response.role_name === "maintain") {
				return "editor";
			}

			return response.permission === "write" ? "contributor" : null;
		},
	};
}

/**
 * Reuses an authorizer's decision for `ttl` milliseconds, e.g. to not ask github on every request. Changed roles take
 * effect after at most `ttl`. Failures are not cached.
 */
export function createCachedAuthorizer(
	authorizer: Authorizer,
	params: { ttl: number; now?: () => number },
): Authorizer {
	const { ttl, now = Date.now } = params;

	/** One entry per user with a session, so it stays small. */
	const decisions = new Map<string, { role: Promise<Role | null>; expiresAt: number }>();

	return {
		developmentOnly: authorizer.developmentOnly ?? false,

		authorize(identity) {
			const key = `${identity.provider}:${identity.id}`;
			const cached = decisions.get(key);

			if (cached != null && cached.expiresAt > now()) {
				return cached.role;
			}

			const entry = { role: authorizer.authorize(identity), expiresAt: now() + ttl };

			decisions.set(key, entry);

			entry.role.catch(() => {
				if (decisions.get(key) === entry) {
					decisions.delete(key);
				}
			});

			return entry.role;
		},
	};
}
