<script setup lang="ts" generic="T extends string | number">
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui';

// A single choice as a row of segments or chips. The row is one Tab stop, and the arrow keys choose
// as they move, as in any group of radio buttons. On Reka's RadioGroup rather than Nuxt UI's, which
// passes on neither the tap on a chosen option nor a name of its own for each option. Nothing is
// selected by default, so an untouched control never submits a value (decisions log §2).
const props = withDefaults(defineProps<{
  options: readonly { value: T; label: string; ariaLabel?: string }[];
  // The group's accessible name: the id of the visible text that names it, or a label of its own
  // where there is none.
  labelledBy?: string;
  label?: string;
  describedBy?: string;
  variant?: 'segments' | 'chips';
  // Off for a required answer: tapping the chosen option again then keeps it. Where it is on, a
  // RatingClearButton belongs beside the label: a second tap is easy to miss, and keys can't do it.
  clearable?: boolean;
}>(), { labelledBy: undefined, label: undefined, describedBy: undefined, variant: 'segments', clearable: true });

const model = defineModel<T | null>({ required: true });

// Reka's payload is any value a radio can hold, so the option is looked up to get its type back.
const choose = (value: unknown) => {
  const option = props.options.find(candidate => candidate.value === value);
  if (option) {
    model.value = option.value;
  }
};

// A radio button can't be unselected, so a second tap is caught before Reka chooses the option
// again. Only a pointer counts (its click has a detail of at least 1). Space must keep the chosen
// option, as on any radio button, and Reka itself clicks the option an arrow key moves to.
const clearOnSecondTap = (event: CustomEvent<{ originalEvent: MouseEvent }>, value: T) => {
  if (props.clearable && value === model.value && event.detail.originalEvent.detail > 0) {
    event.preventDefault();
    model.value = null;
  }
};
</script>

<template>
  <RadioGroupRoot
    :model-value="model"
    :aria-labelledby="labelledBy"
    :aria-label="label"
    :aria-describedby="describedBy"
    :class="variant === 'segments' ? 'flex gap-1.5' : 'flex flex-wrap gap-2'"
    @update:model-value="choose"
  >
    <RadioGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :aria-label="option.ariaLabel"
      :class="[
        toggleClasses,
        variant === 'segments'
          ? 'h-12 min-w-0 flex-1 rounded-md text-base'
          : 'h-11 rounded-full px-4 text-[15px]',
      ]"
      @select="clearOnSecondTap($event, option.value)"
    >
      {{ option.label }}
    </RadioGroupItem>
  </RadioGroupRoot>
</template>
