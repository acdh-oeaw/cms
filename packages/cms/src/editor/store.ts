/** What components of any framework need to show state, and to be told when it changes. */
export interface Store<TState> {
	/** Returns the same object until something changes. */
	getState: () => TState;
	/** Returns a function which stops calling `listener`. */
	subscribe: (listener: () => void) => () => void;
}

export function createStore<TState extends object>(
	initialState: TState,
): Store<TState> & { update: (changes: Partial<TState>) => void } {
	const listeners = new Set<() => void>();
	let state = initialState;

	return {
		getState: () => state,
		subscribe(listener) {
			listeners.add(listener);

			return () => {
				listeners.delete(listener);
			};
		},
		update(changes) {
			state = { ...state, ...changes };

			for (const listener of [...listeners]) {
				listener();
			}
		},
	};
}

/** Remembers the last result, which keeps its identity while the arguments are the same. */
export function memoizeLast<TArgs extends Array<unknown>, TResult>(
	fn: (...args: TArgs) => TResult,
): (...args: TArgs) => TResult {
	let last: { args: TArgs; result: TResult } | undefined;

	return (...args) => {
		if (last == null || last.args.some((arg, index) => !Object.is(arg, args[index]))) {
			last = { args, result: fn(...args) };
		}

		return last.result;
	};
}
