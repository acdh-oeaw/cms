import type { DeploymentStatus } from "../deployments/types.ts";
import type { ApiResult } from "./client.ts";

/** The first minutes are checked more often. */
const initialPeriod = 2 * 60 * 1000;
const initialInterval = 5000;
const laterInterval = 15_000;
/** Nothing may have been started for the revision, or it is not reported. */
const maxUnknownPeriod = 60_000;
const maxPeriod = 30 * 60 * 1000;

interface Tracked {
	/** The entry which was published. */
	entry: string;
	revision: string;
	startedAt: number;
}

export interface DeploymentTracker {
	/** Replaces what was tracked before. */
	start: (params: { entry: string; revision: string }) => void;
	/** Checks for changes until the returned function is called. */
	connect: () => () => void;
}

const storageKey = "cms:deployment";

function readTracked(entry: string, now: number): Tracked | undefined {
	try {
		const tracked = JSON.parse(
			window.sessionStorage.getItem(storageKey) ?? "null",
		) as Tracked | null;

		return tracked?.entry === entry && now - tracked.startedAt < maxPeriod ? tracked : undefined;
	} catch {
		return undefined;
	}
}

/** Without storage, e.g. when it is full, or blocked, the deployment is only followed until the page is left. */
function saveTracked(tracked: Tracked | undefined): void {
	try {
		/** First, so that nothing outdated is left if the new one cannot be stored. */
		window.sessionStorage.removeItem(storageKey);

		if (tracked != null) {
			window.sessionStorage.setItem(storageKey, JSON.stringify(tracked));
		}
	} catch {
		/** Publishing has succeeded, and must not seem to have failed because of this. */
	}
}

/**
 * Follows whether the site shows what was published. Continues after the page was loaded again, since new entries are
 * shown on another page once they are published. Pauses while the page is hidden.
 */
export function createDeploymentTracker(params: {
	/** `undefined` for new entries. */
	entry: string | undefined;
	load: (revision: string) => Promise<ApiResult<{ status?: DeploymentStatus }>>;
	/** Not called with the initial status, which is `pending` if there is something to continue with. */
	onChange: (status: DeploymentStatus | undefined) => void;
}): DeploymentTracker & { initialStatus: DeploymentStatus | undefined } {
	const { entry, load, onChange } = params;

	let tracked = entry != null ? readTracked(entry, Date.now()) : undefined;
	let isKnown = false;
	let isConnected = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function schedule(delay?: number): void {
		clearTimeout(timer);

		if (tracked == null || !isConnected || document.hidden) {
			return;
		}

		const elapsed = Date.now() - tracked.startedAt;

		timer = setTimeout(
			() => {
				void check();
			},
			delay ?? (elapsed < initialPeriod ? initialInterval : laterInterval),
		);
	}

	function finish(status: DeploymentStatus | undefined): void {
		tracked = undefined;
		saveTracked(undefined);
		onChange(status);
	}

	async function check(): Promise<void> {
		const current = tracked!;
		/** Without a connection, or a session, nothing is known, which can change. */
		const result = await load(current.revision).catch(() => undefined);

		if (tracked !== current || !isConnected) {
			return;
		}

		const status = result?.ok === true ? result.data.status : undefined;
		const elapsed = Date.now() - current.startedAt;

		isKnown ||= status != null;

		if (status === "ready" || status === "failed") {
			finish(status);
		} else if (elapsed >= maxPeriod || (!isKnown && elapsed >= maxUnknownPeriod)) {
			finish(undefined);
		} else {
			schedule();
		}
	}

	return {
		initialStatus: tracked != null ? "pending" : undefined,

		start({ entry, revision }) {
			tracked = { entry, revision, startedAt: Date.now() };
			isKnown = false;
			saveTracked(tracked);
			onChange("pending");
			schedule();
		},

		connect() {
			function onVisibilityChange(): void {
				schedule(0);
			}

			isConnected = true;
			document.addEventListener("visibilitychange", onVisibilityChange);
			schedule(0);

			return () => {
				isConnected = false;
				clearTimeout(timer);
				document.removeEventListener("visibilitychange", onVisibilityChange);
			};
		},
	};
}
