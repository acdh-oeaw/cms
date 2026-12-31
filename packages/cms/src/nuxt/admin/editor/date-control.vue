<script setup lang="ts">
import { computed } from "vue";
import { CalendarDays, ChevronLeft, ChevronRight } from "@lucide/vue";
import { DateInput } from "@ui-sdk/vue/date-input";
import {
	CalendarDay,
	CalendarGrid,
	CalendarHeading,
	CalendarNext,
	CalendarPrevious,
	CalendarWeekday,
	CalendarWeekdays,
	CalendarWeeks,
	DatePicker,
	DatePickerContent,
	DatePickerTrigger,
} from "@ui-sdk/vue/date-picker";

/**
 * Dates are stored as `yyyy-mm-dd`. Dates with a time are stored as utc timestamps, and edited in the time zone of the
 * browser.
 */
const props = defineProps<{ label: string; value: string; hasTime: boolean }>();
const emit = defineEmits<{ change: [value: string | null] }>();

function toLocal(value: string): string | null {
	const date = new Date(value);

	if (value === "" || Number.isNaN(date.getTime())) {
		return null;
	}

	if (!props.hasTime) {
		return value;
	}

	const pad = (part: number, length = 2): string => String(part).padStart(length, "0");
	const day = [pad(date.getFullYear(), 4), pad(date.getMonth() + 1), pad(date.getDate())].join("-");

	return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const local = computed(() => toLocal(props.value));

/** Only the calendar for ranges returns more than one. */
function onChange(next: string | [string, string] | null): void {
	const date = Array.isArray(next) ? next[0] : next;

	emit("change", date != null && props.hasTime ? new Date(date).toISOString() : date);
}
</script>

<template>
	<div class="date">
		<DateInput
			locale="en-GB"
			:granularity="hasTime ? 'minute' : 'day'"
			:value="local"
			@value-change="onChange"
		/>
		<DatePicker v-if="!hasTime" locale="en-GB" :value="local" @value-change="onChange">
			<DatePickerTrigger class="trigger" :aria-label="`Calendar ${label}`">
				<CalendarDays aria-hidden="true" />
			</DatePickerTrigger>
			<DatePickerContent>
				<div class="month">
					<CalendarPrevious><ChevronLeft aria-hidden="true" /></CalendarPrevious>
					<CalendarHeading />
					<CalendarNext><ChevronRight aria-hidden="true" /></CalendarNext>
				</div>
				<CalendarGrid>
					<CalendarWeekdays v-slot="{ index }">
						<CalendarWeekday :index="index" />
					</CalendarWeekdays>
					<CalendarWeeks v-slot="{ cell }">
						<CalendarDay :value="cell.date" />
					</CalendarWeeks>
				</CalendarGrid>
			</DatePickerContent>
		</DatePicker>
	</div>
</template>

<style scoped>
.date {
	display: flex;
	align-items: center;
	gap: 0.5rem;
}

/** As wide as the date, also in narrow columns. */
.date > :deep([data-slot="date-input"]) {
	flex-shrink: 0;
	inline-size: max-content;
}

.trigger {
	inline-size: 2rem;
	block-size: 2rem;
	border: 1px solid var(--input);
	border-radius: calc(var(--radius) * 0.8);
}

.month {
	display: flex;
	align-items: center;
	justify-content: space-between;
	inline-size: 100%;
}
</style>
