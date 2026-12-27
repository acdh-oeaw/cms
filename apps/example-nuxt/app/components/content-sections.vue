<script setup lang="ts">
import type { InferEntry } from "@acdh-oeaw/cms/schema";
import {
	Accordion,
	AccordionPanel,
	AccordionHeader,
	AccordionItem,
	AccordionTrigger,
} from "@ui-sdk/vue/accordion";

import type { config } from "../../shared/cms/config.ts";

defineProps<{
	sections: InferEntry<(typeof config)["collections"]["pages"]>["sections"];
}>();
</script>

<template>
	<template v-for="(section, index) of sections" :key="index">
		<section v-if="section.type === 'text'">
			<h2 v-if="section.data.title != null">{{ section.data.title }}</h2>
			<ContentText :value="section.data.content" />
		</section>

		<ul v-else-if="section.type === 'links'">
			<li v-for="(link, linkIndex) of section.data.links" :key="linkIndex">
				<a :href="link.href">{{ link.label }}</a>
			</li>
		</ul>

		<!-- Closed items stay in the page, so that search engines, and searching in the page, find their text. -->
		<Accordion v-else-if="section.type === 'accordion'" collapsible hidden-until-found>
			<AccordionItem
				v-for="(item, itemIndex) of section.data.items"
				:key="itemIndex"
				:value="String(itemIndex)"
			>
				<AccordionHeader>
					<AccordionTrigger>{{ item.title }}</AccordionTrigger>
				</AccordionHeader>
				<AccordionPanel>
					<ContentText :value="item.content" />
				</AccordionPanel>
			</AccordionItem>
		</Accordion>
	</template>
</template>
