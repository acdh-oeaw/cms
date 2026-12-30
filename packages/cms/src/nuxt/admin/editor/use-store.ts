import type { Store } from "../../../editor/public.ts";
import { onScopeDispose, type ShallowRef, shallowRef } from "vue";

/** The state of a store, which is replaced with every change. */
export function useStore<TState>(store: Store<TState>): Readonly<ShallowRef<TState>> {
	const state = shallowRef(store.getState());

	onScopeDispose(
		store.subscribe(() => {
			state.value = store.getState();
		}),
	);

	return state;
}
