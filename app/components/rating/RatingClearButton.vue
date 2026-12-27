<script setup lang="ts" generic="T extends string | number">
// Clears an optional RatingSegmentControl. It shows once something is chosen; radio buttons have no
// other way back to "not answered" that a keyboard can use or a newcomer would find.
const props = defineProps<{
  // What it clears, for its accessible name.
  label: string;
  // The id that names the control through its own labelledBy.
  labelledBy: string;
}>();
const model = defineModel<T | null>({ required: true });

// The button goes away once there is nothing to clear, so focus moves to the first option.
const clear = () => {
  model.value = null;
  document.querySelector<HTMLElement>(`[role="radiogroup"][aria-labelledby="${props.labelledBy}"] [role="radio"]`)?.focus();
};
</script>

<template>
  <UButton
    v-if="model !== null"
    :label="$t('common.clear')"
    :aria-label="$t('rating.clearLabel', { label })"
    variant="link"
    size="lg"
    class="h-11 px-1 text-[15px] font-semibold"
    @click="clear"
  />
</template>
