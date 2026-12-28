import { getEntryUrl } from "./admin/shared/urls.ts";
import { type Actor, getAuthor } from "./auth/types.ts";
import type { Comment, Comments } from "./comments.ts";
import type { Drafts } from "./drafts.ts";
import type { Logger } from "./logger.ts";
import type { Config } from "./schema/config.ts";
import {
	type Author,
	type ContentStorage,
	type Revision,
	resolvePublished,
} from "./storage/types.ts";
import { getEntryLabel } from "./summaries.ts";
import { type EntryTarget, resolveTarget } from "./target.ts";

interface BaseEvent {
	target: EntryTarget;
	/** The title of the entry, or the label of the singleton. */
	label: string;
	/** Where it is edited. */
	url: string;
	/** Who did it, e.g. to not notify them. */
	actor: Author;
}

/** Something others may want to know about, for `onEvent`. Email addresses are included, so do not pass it to the browser. */
export type CmsEvent = BaseEvent &
	(
		| { type: "changes-requested"; requestedBy: Author; note: string }
		| { type: "comment-added"; comment: Comment }
		/** The published entry. There is no event for drafts which are discarded. */
		| { type: "deleted" }
		/** With a `locale` if only this language was published. */
		| { type: "published"; locale?: string }
		/** `requestedBy` is who asked for the review. */
		| { type: "review-approved"; requestedBy: Author }
		| { type: "review-requested" }
	);

/** Omits from each member of a union. */
type EventDetails<TEvent = CmsEvent> = TEvent extends CmsEvent
	? Omit<TEvent, keyof BaseEvent>
	: never;

export type EventHandler = (event: CmsEvent) => Promise<void> | void;

/**
 * Calls `onEvent` after something was done, by the admin ui, or by code of the app. By then it is saved, so nothing here can
 * make it fail: errors are only logged.
 */
export function withEvents(params: {
	config: Config;
	baseUrl: string;
	storage: ContentStorage;
	drafts: Drafts;
	comments: Comments;
	onEvent: EventHandler;
	logger: Logger;
}): { drafts: Drafts; comments: Comments } {
	const { config, baseUrl, storage, drafts, comments, onEvent, logger } = params;

	function logError(error: unknown): void {
		logger.error("Handling an event failed.", error);
	}

	async function getLabel(target: EntryTarget, revision?: Revision): Promise<string> {
		const { descriptor, path } = resolveTarget(config, target).unwrap();

		if (target.kind === "singleton" || descriptor.kind === "singleton") {
			return descriptor.label;
		}

		const { published, draft } =
			revision == null ? await drafts.load(target) : { published: undefined, draft: undefined };
		const data =
			revision != null ? await storage.read(revision, path) : (draft?.data ?? published?.data);

		return getEntryLabel(descriptor, target.id, data);
	}

	/**
	 * Waits for what the event consists of, but not for the handler, so that e.g. a slow mail server does not keep an editor
	 * waiting. The handler is still called before the response is sent, which `after()` of next.js needs.
	 */
	async function emit(
		{ target, actor }: { target: EntryTarget; actor: Actor },
		getDetails: () => EventDetails | Promise<EventDetails | undefined> | undefined,
		label?: string,
	): Promise<void> {
		try {
			const details = await getDetails();

			if (details == null) {
				return;
			}

			const event = {
				...details,
				target,
				label: label ?? (await getLabel(target)),
				url: new URL(getEntryUrl(target), baseUrl).href,
				actor: getAuthor(actor),
			} as CmsEvent;

			Promise.resolve(onEvent(event)).catch(logError);
		} catch (error) {
			logError(error);
		}
	}

	return {
		drafts: {
			...drafts,

			async publish(input) {
				const result = await drafts.publish(input);

				if (result.isOk()) {
					const { locale } = input;
					/** What is published now, not what may be left in the draft. */
					const label = await getLabel(input.target, result.value.revision).catch(() => undefined);

					await emit(
						input,
						() => ({ type: "published", ...(locale != null && { locale }) }),
						label,
					);
				}

				return result;
			},

			async requestReview(input) {
				const result = await drafts.requestReview(input);

				if (result.isOk()) {
					await emit(input, () => ({ type: "review-requested" }));
				}

				return result;
			},

			async approve(input) {
				const result = await drafts.approve(input);

				if (result.isOk()) {
					await emit(input, async () => {
						const { target } = input;
						const review = await drafts.getReview({ target, revision: result.value });

						return review != null
							? { type: "review-approved", requestedBy: review.requestedBy }
							: undefined;
					});
				}

				return result;
			},

			async requestChanges(input) {
				const result = await drafts.requestChanges(input);

				if (result.isOk()) {
					await emit(input, async () => {
						const { target, note } = input;
						const review = await drafts.getReview({ target, revision: result.value });

						return review != null
							? { type: "changes-requested", requestedBy: review.requestedBy, note }
							: undefined;
					});
				}

				return result;
			},

			async remove(input) {
				/** Not known anymore afterwards. */
				const label = await resolvePublished(storage)
					.then((revision) => getLabel(input.target, revision))
					.catch(() => undefined);
				const result = await drafts.remove(input);

				/** Without a value, there only was a draft. */
				if (result.isOk() && result.value != null) {
					await emit(input, () => ({ type: "deleted" }), label);
				}

				return result;
			},
		},

		comments: {
			...comments,

			async add(input) {
				const result = await comments.add(input);

				if (result.isOk()) {
					await emit(input, () => ({ type: "comment-added", comment: result.value }));
				}

				return result;
			},
		},
	};
}
