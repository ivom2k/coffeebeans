<script setup lang="ts">
// Where the beans were grown, when the bag says. Chips with a remove button each, and a search
// field that finds a region or a country by its Estonian name.
const origins = defineModel<string[]>({ required: true });

const places = useOriginOptions();
const labelId = useId();
const root = useTemplateRef('root');

// A chip's remove button goes with its chip, and focus with it: on to the field they stand in.
const keepFocus = async () => {
  await nextTick();
  if (document.activeElement === document.body) {
    root.value?.querySelector('input')?.focus();
  }
};
</script>

<template>
  <div
    ref="root"
    class="flex min-w-0 flex-1 basis-70 flex-col gap-2.5"
  >
    <h2
      :id="labelId"
      class="text-[17px] font-bold text-highlighted"
    >
      {{ $t('catalogue.origin') }}
    </h2>
    <UInputMenu
      v-model="origins"
      :items="places"
      value-key="value"
      multiple
      :aria-labelledby="labelId"
      :placeholder="$t('catalogue.originPlaceholder')"
      v-bind="codeInput"
      size="lg"
      class="w-full"
      :ui="{ tagsItem: 'text-sm', tagsItemDelete: 'size-6 justify-center' }"
      @remove-tag="keepFocus"
    />
  </div>
</template>
