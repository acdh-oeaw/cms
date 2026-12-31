/** How long fields may take to be rendered, e.g. after switching the language. */
const maxFrames = 60;

const focusable =
	'input:not([type="hidden"]), textarea, button, [contenteditable="true"], [tabindex="0"]';

function nextFrame(): Promise<void> {
	return new Promise((resolve) => {
		requestAnimationFrame(() => {
			resolve();
		});
	});
}

/** Blocks in rich text are forms of their own, whose paths do not start at the entry. */
function find(root: HTMLElement, selector: string): HTMLElement | undefined {
	return [...root.querySelectorAll<HTMLElement>(selector)].find(
		(element) => element.closest(".ProseMirror") == null,
	);
}

function getControl(field: HTMLElement): HTMLElement | undefined {
	return [...field.querySelectorAll<HTMLElement>(focusable)].find(
		(element) =>
			element.tabIndex >= 0 &&
			!element.matches(":disabled") &&
			element.closest('[role="toolbar"], [aria-hidden="true"]') == null &&
			element.checkVisibility(),
	);
}

/**
 * Moves the focus to a field, and expands the items it is in. Fields need their dot path in `data-field`, and buttons
 * which expand an item the one of the item in `data-expands`, and `aria-expanded`. Resolves with whether there is such a
 * field in `root`, e.g. the form.
 */
export async function focusField(root: HTMLElement, path: string): Promise<boolean> {
	const keys = path.split(".");
	const items = keys.map((_, index) => CSS.escape(keys.slice(0, index + 1).join(".")));

	for (let frame = 0; frame < maxFrames; frame++) {
		/** From the outside in, since what is in an item may only be rendered once it is expanded. */
		const button = items
			.map((item) => find(root, `[data-expands="${item}"][aria-expanded="false"]`))
			.find((element) => element != null);

		if (button != null) {
			button.click();
		} else {
			const field = find(root, `[data-field="${items.at(-1)!}"]`);
			const control = field != null ? getControl(field) : undefined;

			if (control != null) {
				/** Not below the header, which is sticky. */
				control.focus({ preventScroll: true });
				control.scrollIntoView({ block: "center" });

				return true;
			}
		}

		// oxlint-disable-next-line no-await-in-loop
		await nextFrame();
	}

	return false;
}
