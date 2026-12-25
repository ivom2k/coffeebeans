<script setup lang="ts" generic="T extends string | number">
// A form field that opens a searchable list. Named by its label and its own text: by the label
// alone, as USelectMenu is in a form field, a screen reader would never say what is chosen.
const model = defineModel<T | undefined>({ required: true });
const props = defineProps<{
  label: string;
  items: readonly { label: string; value: T }[];
  placeholder: string;
  searchPlaceholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  // The option that adds what was typed when nothing matches it. Without it, there is none.
  createLabel?: (typed: string) => string;
}>();
const emit = defineEmits<{ create: [typed: string] }>();

// The whole option rather than its value: USelectMenu's types can't follow a generic value key.
const chosen = computed(() => props.items.find(item => item.value === model.value));

const labelId = useId();
const pickerId = useId();
</script>

<template>
  <UFormField
    :hint="hint"
    :error="error"
    :required="required"
  >
    <template #label>
      <span :id="labelId">{{ label }}</span>
    </template>
    <USelectMenu
      :id="pickerId"
      :model-value="chosen"
      :aria-labelledby="`${labelId} ${pickerId}`"
      :items="[...items]"
      by="value"
      :create-item="createLabel !== undefined"
      :placeholder="placeholder"
      :search-input="{ placeholder: searchPlaceholder ?? $t('common.search'), ...codeInput }"
      size="xl"
      class="min-h-11 w-full"
      @update:model-value="item => model = item?.value"
      @create="typed => emit('create', typed)"
    >
      <template
        v-if="createLabel"
        #create-item-label="{ item }"
      >
        {{ createLabel(item) }}
      </template>
    </USelectMenu>
  </UFormField>
</template>
