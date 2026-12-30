import { getMoveMessage } from "../../../admin/shared/messages.ts";
import {
	type ReorderDraft,
	createChange,
	createReorder,
	definePrimitive,
	reorderMessage,
} from "@ui-sdk/core";
import { createParts } from "@ui-sdk/vue/primitive";

interface SortableListOptions {
	/** The keys of the items, in order. */
	value: Array<string>;
	/** What the items are called, in the same order. */
	labels: ReadonlyArray<string>;
	onValueChange?: (value: Array<string>) => void;
}

interface SortableListState {
	value: Array<string>;
	moving: ReorderDraft | null;
}

/**
 * A list with items which are dragged by a handle, with the pointer or the keyboard, or moved with buttons, which also
 * work with screen readers that keep the arrow keys for themselves.
 */
const sortableList = definePrimitive({
	name: "sortable-list",
	options: { value: "value", labels: "value", onValueChange: "callback" },
	controlled: ["value"],
	state: (options: SortableListOptions): SortableListState => {
		return { value: options.value, moving: null };
	},
	sync: (options) => {
		return { value: options.value };
	},
	api: (context) => {
		const change = createChange(context);

		const reorder = createReorder<SortableListState>(context, {
			slot: "item",
			key: "value",
			draft: "moving",
			/** Items can be higher than the page, which has to scroll then. */
			preview: true,
			set: (value, details) => change("value", value, details),
			label(key) {
				const { value, labels } = context.options();

				return labels[value.indexOf(key)];
			},
			message(message) {
				return message.type === "drop"
					? getMoveMessage(message.label, message.position - 1, message.total)
					: reorderMessage(message);
			},
		});

		return {
			reorder,
			/** Stays where it is at the ends of the list. */
			moveBy(key: string, offset: -1 | 1): void {
				reorder.move(key, context.store.get().value.indexOf(key) + offset);
			},
		};
	},
	slots: (slot) => {
		/** Not `disabled` at the ends of the list, which would lose the focus. */
		const createMoveSlot = (offset: -1 | 1) =>
			slot<{ value: string }>({
				props: { value: "string" },
				attrs: (state, { key }) => {
					const next = state.value.indexOf(key) + offset;

					return {
						type: "button",
						"aria-disabled": next < 0 || next >= state.value.length ? "true" : undefined,
					};
				},
				press: ({ api, key }) => {
					api.moveBy(key, offset);
				},
			});

		return {
			root: slot<object, { order: Array<string> }>({
				state: (state, { api }) => {
					return { order: api.reorder.order(state) };
				},
			}),
			item: slot<{ value: string }>({
				props: { value: "string" },
				attrs: (state, { api, key }) => {
					return { "data-moving": api.reorder.moving(state, key) ? "" : undefined };
				},
				bind: (el, part) => part.api.reorder.bind(el, part),
			}),
			handle: slot<{ value: string }>({
				props: { value: "string" },
				attrs: () => {
					return { type: "button", style: "touch-action:none" };
				},
				on: {
					keydown: (event, { api, key }) => {
						api.reorder.keydown(event, key);
					},
					pointerdown: (event, { api, key }) => {
						api.reorder.pointerdown(event, key);
					},
				},
			}),
			up: createMoveSlot(-1),
			down: createMoveSlot(1),
		};
	},
});

export const {
	Root: SortableList,
	Item: SortableItem,
	Handle: SortableHandle,
	Up: SortableUp,
	Down: SortableDown,
} = createParts(sortableList, {
	root: "ol",
	item: "li",
	handle: "button",
	up: "button",
	down: "button",
});
