import {
	type KeyedItems,
	type Path,
	addItem,
	createKeys,
	duplicateItem,
	getInitiallyCollapsed,
	isAllCollapsed,
	removeItem,
	syncKeys,
	toggleAllCollapsed,
	toggleCollapsed,
} from "../../../editor/public.ts";
import { computed, type ComputedRef, type Ref, shallowRef, watch } from "vue";

import { useForm } from "./use-entry-editor.ts";

export interface ItemList<T> {
	items: ComputedRef<ReadonlyArray<T>>;
	keys: Ref<ReadonlyArray<string>>;
	/** Stay the same objects while items are edited, so that not all of them render again. */
	paths: ComputedRef<ReadonlyArray<Path>>;
	add: (item: T) => void;
	duplicate: (index: number) => void;
	remove: (index: number) => void;
	/** Sorts the items like `keys`. */
	reorder: (keys: ReadonlyArray<string>) => void;
	collapsed: Ref<ReadonlySet<string>>;
	isAllCollapsed: ComputedRef<boolean>;
	toggle: (key: string) => void;
	toggleAll: () => void;
}

/** The items of an array, or blocks field. `copyItem` returns what is added when duplicating one. */
export function useItemList<T>(getPath: () => Path, copyItem: (item: T) => T): ItemList<T> {
	const { getValue, setValue } = useForm();

	const items = computed(() => {
		const value = getValue(getPath());

		return Array.isArray(value) ? (value as ReadonlyArray<T>) : [];
	});
	const keys = shallowRef<ReadonlyArray<string>>(createKeys(items.value));
	const collapsed = shallowRef(getInitiallyCollapsed(keys.value));

	/** Before anything renders with keys which do not match. */
	watch(
		items,
		(next) => {
			keys.value = syncKeys(keys.value, next);
		},
		{ flush: "sync" },
	);

	function commit(next: KeyedItems<T>): void {
		keys.value = next.keys;
		setValue(getPath(), [...next.items]);
	}

	function getList(): KeyedItems<T> {
		return { items: items.value, keys: keys.value };
	}

	return {
		items,
		keys,
		paths: computed(() => keys.value.map((_, index) => [...getPath(), index])),
		add(item) {
			commit(addItem(getList(), item));
		},
		duplicate(index) {
			commit(duplicateItem(getList(), index, copyItem));
		},
		remove(index) {
			commit(removeItem(getList(), index));
		},
		reorder(next) {
			const list = getList();

			commit({ items: next.map((key) => list.items[list.keys.indexOf(key)]!), keys: next });
		},
		collapsed,
		isAllCollapsed: computed(() => isAllCollapsed(collapsed.value, keys.value)),
		toggle(key) {
			collapsed.value = toggleCollapsed(collapsed.value, key);
		},
		toggleAll() {
			collapsed.value = toggleAllCollapsed(collapsed.value, keys.value);
		},
	};
}
