<script setup lang="ts" generic="T extends string | number">
// A form field that opens a searchable list. Named by its label and its own text: by the label
// alone, as USelectMenu is in a form field, a screen reader would never say what is chosen.
// What the parent sets beyond the props (size, data-field) is meant for the field, not for the box
// that holds the field and its button.
defineOptions({ inheritAttrs: false });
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
  // The button under the field that adds a new one. The option above shows only once a search
  // finds nothing, so on its own nobody learns that adding is possible.
  addLabel?: string;
}>();
const emit = defineEmits<{ create: [typed: string]; add: [] }>();

// The whole option rather than its value: USelectMenu's types can't follow a generic value key.
const chosen = computed(() => props.items.find(item => item.value === model.value));

const labelId = useId();
const pickerId = useId();
</script>

<template>
  <div>
    <UFormField
      v-bind="$attrs"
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
    <UButton
      v-if="addLabel"
      data-add
      icon="i-lucide-plus"
      :label="addLabel"
      variant="link"
      class="mt-1.5 min-h-11 px-0"
      @click="emit('add')"
    />
  </div>
</template>
