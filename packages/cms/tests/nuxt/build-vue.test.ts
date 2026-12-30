import { expect, test } from "bun:test";

import { compileComponent } from "../../scripts/build-vue.ts";

function compile(source: string) {
	return compileComponent(source, "/src/example.vue", "/src");
}

test("compiles a component to javascript, and scopes its styles", () => {
	const { code, styles } = compile(`<script setup lang="ts">
import Other from "./other.vue";
import { format } from "./format.ts";

defineProps<{ value: string }>();
</script>
<template><Other>{{ format(value) }}</Other></template>
<style scoped>p { color: red; }</style>`);

	expect(code).toContain('from "./other.js"');
	expect(code).toContain('from "./format.js"');
	expect(code).not.toContain("<{");
	const id = /__scopeId = "(?<id>[^"]+)"/.exec(code)!.groups!.id!;
	expect(styles.join("")).toContain(`p[${id}]`);
});

test("does not allow components which are not imported", () => {
	expect(() =>
		compile('<script setup lang="ts">\n/** */\n</script>\n<template><Other /></template>'),
	).toThrow('"Other" is not imported');
});
