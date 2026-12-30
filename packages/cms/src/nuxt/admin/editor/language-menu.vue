<script setup lang="ts">
import {
	getLanguageMenuLabel,
	getTranslationProgress,
	languageStatusLabels,
} from "../../../admin/shared/messages.ts";
import type { EditorLanguages } from "../../../editor/public.ts";
import { ChevronDown, CircleAlert, Globe, Trash2 } from "@lucide/vue";
import {
	Menu,
	MenuCheckboxItem,
	MenuContent,
	MenuGroup,
	MenuGroupLabel,
	MenuItem,
	MenuItemIndicator,
	MenuRadioGroup,
	MenuRadioItem,
	MenuSeparator,
	MenuTrigger,
} from "@ui-sdk/vue/menu";

/** Switches the language of the whole form, and the one to compare with. */
defineProps<{ languages: EditorLanguages; compareLocale: string | undefined }>();
const emit = defineEmits<{
	select: [locale: string];
	/** Shows another language next to the one which is edited, or none. */
	compare: [locale: string | undefined];
	remove: [];
}>();
</script>

<template>
	<Menu @action="emit('remove')">
		<MenuTrigger :aria-label="getLanguageMenuLabel(languages)">
			<Globe aria-hidden="true" />
			{{ languages.selected.label }}
			<span class="muted">{{ getTranslationProgress(languages) }}</span>
			<CircleAlert v-if="languages.hasOtherIssues" aria-hidden="true" class="danger" />
			<ChevronDown aria-hidden="true" />
		</MenuTrigger>
		<MenuContent align="end">
			<MenuRadioGroup
				aria-label="Languages"
				:value="languages.selected.id"
				@value-change="(locale) => emit('select', locale)"
			>
				<MenuRadioItem
					v-for="item in languages.items"
					:key="item.id"
					:value="item.id"
					close-on-select
				>
					<MenuItemIndicator />
					{{ item.label }}
					<span v-if="item.status != null" class="muted">
						{{ languageStatusLabels[item.status] }}
					</span>
				</MenuRadioItem>
			</MenuRadioGroup>
			<template v-if="languages.others.length > 0">
				<MenuSeparator />
				<MenuGroup>
					<MenuGroupLabel>Compare with</MenuGroupLabel>
					<MenuCheckboxItem
						v-for="item in languages.others"
						:key="item.id"
						:value="`compare:${item.id}`"
						:checked="item.id === compareLocale"
						close-on-select
						@checked-change="(isChecked) => emit('compare', isChecked ? item.id : undefined)"
					>
						<MenuItemIndicator />
						{{ item.label }}
					</MenuCheckboxItem>
				</MenuGroup>
			</template>
			<template v-if="languages.canRemove">
				<MenuSeparator />
				<MenuItem value="remove" class="danger">
					<Trash2 aria-hidden="true" />
					Remove {{ languages.selected.label }} translation
				</MenuItem>
			</template>
		</MenuContent>
	</Menu>
</template>

<style scoped>
.muted {
	color: var(--muted-fg);
}

.danger {
	color: var(--danger-subtle-fg);
}
</style>
