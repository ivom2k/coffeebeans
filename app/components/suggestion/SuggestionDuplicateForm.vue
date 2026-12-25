<script setup lang="ts">
import type { MarkDuplicateRequest, SuggestionType } from '#shared/types/suggestion';

// "Juba olemas": the catalogue record the suggestion turned out to be, picked from the whole
// catalogue (drafts included, which only the admin sees) or chosen from "Sarnased kataloogis".
// The photo is deleted with this decision too, so a missing barcode goes into the coffee first.
const chosen = defineModel<number | undefined>({ required: true });
const props = defineProps<{ type: SuggestionType; hasPhoto: boolean; saving: boolean; failed: boolean }>();
const emit = defineEmits<{ attempt: []; submit: [target: MarkDuplicateRequest] }>();

const { t } = useI18n();
const id = useId();

// Only the list this type picks from. The type is fixed for the form's life: the queue mounts a
// new one for each suggestion.
const coffees = props.type === 'COFFEE_BEAN' ? useCatalogueCoffees().coffees : null;
const models = props.type === 'MACHINE_MODEL' ? useMachineModels().models : null;

const form = useTemplateRef('form');

// A draft or archived coffee says so, as in the similar list.
const items = computed(() => [
  ...(coffees?.value ?? []).map(coffee => ({
    value: coffee.id,
    label: coffee.status === 'PUBLISHED'
      ? `${coffee.brandName} ${coffee.name}`
      : `${coffee.brandName} ${coffee.name} (${t(`catalogue.status.${coffee.status}`)})`,
  })),
  ...(models?.value ?? []).map(model => ({ value: model.modelId, label: `${model.manufacturerName} ${model.modelName}` })),
]);

const pickerButton = () => form.value?.querySelector<HTMLElement>('[data-field="record"] button');
const { shown, check } = useFormProblems<'record'>({
  problems: () => (chosen.value === undefined ? ['record'] : []),
  fieldOf: pickerButton,
});
const missing = computed(() => (shown.value.length > 0
  ? t(props.type === 'COFFEE_BEAN' ? 'suggestionQueue.duplicate.coffeeMissing' : 'suggestionQueue.duplicate.machineMissing')
  : undefined));

// "Vali see" stands above, out of sight of this form: focus shows where the choice landed.
defineExpose({ focusPicker: () => pickerButton()?.focus() });

const submit = async () => {
  emit('attempt');
  if (await check() && chosen.value !== undefined) {
    emit('submit', props.type === 'COFFEE_BEAN' ? { coffeeBeanId: chosen.value } : { machineModelId: chosen.value });
  }
};
</script>

<template>
  <form
    ref="form"
    class="flex flex-col gap-4 rounded-lg bg-muted p-4"
    :aria-labelledby="`${id}-title`"
    novalidate
    @submit.prevent="submit"
  >
    <h3
      :id="`${id}-title`"
      class="sr-only"
    >
      {{ $t('suggestionQueue.actions.exists') }}
    </h3>
    <SitePicker
      v-model="chosen"
      data-field="record"
      :label="$t(type === 'COFFEE_BEAN' ? 'suggestionQueue.duplicate.coffee' : 'suggestionQueue.duplicate.machine')"
      :items="items"
      :placeholder="$t(type === 'COFFEE_BEAN' ? 'suggestionQueue.duplicate.coffeePlaceholder' : 'suggestionQueue.duplicate.machinePlaceholder')"
      :search-placeholder="$t('suggestionQueue.duplicate.search')"
      :error="missing"
      required
      size="lg"
    />
    <p
      v-if="type === 'COFFEE_BEAN' && hasPhoto"
      class="flex gap-2 text-sm/relaxed text-default"
    >
      <UIcon
        name="i-lucide-scan-barcode"
        class="mt-0.5 size-5 shrink-0 text-muted"
      />
      <span>
        {{ $t('suggestionQueue.duplicate.barcodeHint') }}
        <NuxtLinkLocale
          v-if="chosen !== undefined"
          :to="`/admin/kohvid/${chosen}`"
          target="_blank"
          class="font-semibold text-primary underline underline-offset-2 hover:decoration-2"
        >{{ $t('suggestionQueue.duplicate.openEditor') }}<span class="sr-only"> {{ $t('suggestionQueue.opensNewTab') }}</span></NuxtLinkLocale>
      </span>
    </p>
    <p
      v-if="failed"
      role="alert"
      class="text-sm text-error"
    >
      {{ $t('suggestionQueue.failed') }}
    </p>
    <SiteSubmitButton
      :label="$t('suggestionQueue.duplicate.confirm')"
      :sending="saving"
      :block="false"
      class="h-12 self-start text-base"
    />
  </form>
</template>
