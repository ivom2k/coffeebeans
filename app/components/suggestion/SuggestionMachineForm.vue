<script setup lang="ts">
import type { Ref } from 'vue';
import type { MachineCatalogueConflict, MachineCatalogueInput, MachineKind } from '#shared/types/machine';
import type { MachineSuggestionDetails } from '#shared/types/suggestion';

// "Lisa kataloogi" for a machine (decisions log §6): the manufacturer picked from the list or
// added here, then the model's name, slug and kind, pre-filled from what the user typed. A
// manufacturer the list already has under the same slug is picked for the admin. The server
// checks it all again; the unique constraints decide what is taken.
const props = defineProps<{
  details: MachineSuggestionDetails;
  saving: boolean;
  conflict: MachineCatalogueConflict | null;
}>();
const emit = defineEmits<{ submit: [input: MachineCatalogueInput] }>();

const { t } = useI18n();
const id = useId();
// Fetched when the form opens, so a coffee suggestion never asks for them.
const { manufacturers } = useManufacturers();

const findSameManufacturer = () => manufacturers.value.find(maker => maker.slug === toSlug(props.details.manufacturer));

// Either one from the list or a new one; the picker's "add" switches to the new one.
const manufacturerId: Ref<number | undefined> = shallowRef(findSameManufacturer()?.id);
const creating: Ref<boolean> = shallowRef(manufacturerId.value === undefined && props.details.manufacturer !== '');
const newName: Ref<string> = shallowRef(props.details.manufacturer);
const newSlug: Ref<string> = shallowRef(toSlug(props.details.manufacturer));
const newSlugByHand: Ref<boolean> = shallowRef(false);
const modelName: Ref<string> = shallowRef(props.details.model);
const modelSlug: Ref<string> = shallowRef(toSlug(props.details.model));
const modelSlugByHand: Ref<boolean> = shallowRef(false);
const kind: Ref<MachineKind | undefined> = shallowRef(props.details.kind ?? undefined);
const submitted: Ref<boolean> = shallowRef(false);
const form = useTemplateRef('form');

// The list may arrive after the form: pick the same manufacturer once it does, unless the admin
// has already chosen.
watch(manufacturers, () => {
  const same = findSameManufacturer();
  if (same && manufacturerId.value === undefined) {
    manufacturerId.value = same.id;
    creating.value = false;
  }
});

watch(newName, (value) => {
  newSlug.value = suggestedSlug({ brandSlug: null, name: value, current: newSlug.value, editedByHand: newSlugByHand.value });
});
watch(modelName, (value) => {
  modelSlug.value = suggestedSlug({ brandSlug: null, name: value, current: modelSlug.value, editedByHand: modelSlugByHand.value });
});

const manufacturerItems = computed(() => manufacturers.value.map(maker => ({ label: maker.name, value: maker.id })));
const kindItems = computed(() => (['AUTOMATIC', 'PORTAFILTER'] as const).map(value => ({ value, label: t(`machineKind.${value}`) })));

const startCreating = (typed: string) => {
  newName.value = typed.trim();
  newSlug.value = toSlug(newName.value);
  newSlugByHand.value = false;
  manufacturerId.value = undefined;
  creating.value = true;
};

const pickExisting = () => {
  creating.value = false;
};

// A slug follows its name until typed by hand, and again once that field is emptied.
const editNewSlug = (value: string | number) => {
  newSlug.value = String(value);
  newSlugByHand.value = newSlug.value !== '';
};
const editModelSlug = (value: string | number) => {
  modelSlug.value = String(value);
  modelSlugByHand.value = modelSlug.value !== '';
};

// The server's 409, shown on its field until that part of the form changes: a new value may be
// free, so it can be sent again.
const conflict: Ref<MachineCatalogueConflict | null> = shallowRef(props.conflict);
watch([manufacturerId, creating, newName, newSlug, modelName, modelSlug], () => {
  conflict.value = null;
});

const required = (isMissing: boolean) => (submitted.value && isMissing ? t('suggestionQueue.machine.required') : undefined);
const slugError = (slug: string) => (submitted.value && !slugPattern.test(slug) ? t('catalogue.slugInvalid') : undefined);
const conflictText = (reason: MachineCatalogueConflict['reason']) =>
  (conflict.value?.reason === reason ? t(`suggestionQueue.machine.${reason}`) : undefined);

const errors = computed(() => ({
  manufacturer: required(!creating.value && manufacturerId.value === undefined),
  newName: conflictText('manufacturerNameTaken') ?? required(newName.value.trim() === ''),
  newSlug: conflictText('manufacturerSlugTaken') ?? slugError(newSlug.value),
  modelName: conflictText('modelNameTaken') ?? required(modelName.value.trim() === ''),
  modelSlug: conflictText('modelSlugTaken') ?? slugError(modelSlug.value),
  kind: required(kind.value === undefined),
}));

const fieldErrors = computed(() => [
  ['manufacturer', creating.value ? undefined : errors.value.manufacturer],
  ['newName', creating.value ? errors.value.newName : undefined],
  ['newSlug', creating.value ? errors.value.newSlug : undefined],
  ['modelName', errors.value.modelName],
  ['modelSlug', errors.value.modelSlug],
  ['kind', errors.value.kind],
] as const);

const manufacturerOf = (): MachineCatalogueInput['manufacturer'] | null => {
  if (creating.value) {
    return { name: newName.value.trim(), slug: newSlug.value };
  }
  return manufacturerId.value === undefined ? null : { id: manufacturerId.value };
};

// Checked on submit; focus goes to the first field that needs attention.
const submit = async () => {
  submitted.value = true;
  await nextTick();
  const firstError = fieldErrors.value.find(([, error]) => error !== undefined);
  const manufacturer = manufacturerOf();
  if (firstError || manufacturer === null || kind.value === undefined) {
    form.value?.querySelector<HTMLElement>(`[data-field="${firstError?.[0] ?? 'manufacturer'}"] :is(input, button, textarea)`)?.focus();
    return;
  }
  emit('submit', { manufacturer, name: modelName.value.trim(), slug: modelSlug.value, kind: kind.value });
};

// A conflict from the server points at its field too.
watch(() => props.conflict, async (value) => {
  conflict.value = value;
  if (value) {
    await nextTick();
    const field = { manufacturerNameTaken: 'newName', manufacturerSlugTaken: 'newSlug', modelNameTaken: 'modelName', modelSlugTaken: 'modelSlug' }[value.reason];
    form.value?.querySelector<HTMLElement>(`[data-field="${field}"] input`)?.focus();
  }
});

// Names and codes, not prose: no autocorrect or capitalisation (forms guide).
const codeInput = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false' } as const;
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
      class="text-[15px] font-bold text-highlighted"
    >
      {{ $t('suggestionQueue.machine.title') }}
    </h3>

    <div
      v-if="!creating"
      data-field="manufacturer"
    >
      <UFormField
        :label="$t('suggestionQueue.machine.manufacturer')"
        :error="errors.manufacturer"
        required
        size="lg"
      >
        <USelectMenu
          v-model="manufacturerId"
          :items="manufacturerItems"
          value-key="value"
          create-item
          :placeholder="$t('suggestionQueue.machine.manufacturerPlaceholder')"
          :search-input="{ placeholder: $t('suggestionQueue.machine.manufacturerSearch') }"
          size="xl"
          class="w-full"
          @create="startCreating"
        >
          <template #create-item-label="{ item }">
            {{ $t('suggestionQueue.machine.manufacturerCreate', { name: item }) }}
          </template>
        </USelectMenu>
      </UFormField>
    </div>

    <fieldset
      v-else
      class="flex flex-col gap-3 rounded-md bg-default p-3 ring ring-default ring-inset"
    >
      <legend class="float-left mb-1 w-full text-sm font-semibold text-highlighted">
        {{ $t('suggestionQueue.machine.newManufacturer') }}
      </legend>
      <div data-field="newName">
        <UFormField
          :label="$t('suggestionQueue.machine.manufacturerName')"
          :error="errors.newName"
          required
          size="lg"
        >
          <UInput
            v-model="newName"
            maxlength="100"
            required
            v-bind="codeInput"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </div>
      <div data-field="newSlug">
        <UFormField
          :label="$t('suggestionQueue.machine.manufacturerSlug')"
          :error="errors.newSlug"
          required
          size="lg"
        >
          <UInput
            :model-value="newSlug"
            maxlength="120"
            required
            v-bind="codeInput"
            size="xl"
            class="w-full"
            @update:model-value="editNewSlug"
          />
        </UFormField>
      </div>
      <UButton
        :label="$t('suggestionQueue.machine.pickExisting')"
        color="neutral"
        variant="link"
        class="min-h-11 self-start px-0"
        @click="pickExisting"
      />
    </fieldset>

    <div data-field="modelName">
      <UFormField
        :label="$t('suggestionQueue.machine.model')"
        :error="errors.modelName"
        required
        size="lg"
      >
        <UInput
          v-model="modelName"
          maxlength="100"
          required
          v-bind="codeInput"
          size="xl"
          class="w-full"
        />
      </UFormField>
    </div>
    <div data-field="modelSlug">
      <UFormField
        :label="$t('suggestionQueue.machine.modelSlug')"
        :error="errors.modelSlug"
        required
        size="lg"
      >
        <UInput
          :model-value="modelSlug"
          maxlength="120"
          required
          v-bind="codeInput"
          size="xl"
          class="w-full"
          @update:model-value="editModelSlug"
        />
      </UFormField>
    </div>
    <div data-field="kind">
      <UFormField
        :error="errors.kind"
        required
      >
        <URadioGroup
          v-model="kind"
          :items="kindItems"
          :legend="$t('suggestionQueue.machine.kind')"
          name="kind"
          size="lg"
          required
          :ui="{ legend: 'mb-2 text-sm font-semibold text-highlighted', item: 'min-h-10 items-center' }"
        />
      </UFormField>
    </div>

    <UButton
      type="submit"
      :label="$t('suggestionQueue.machine.save')"
      :loading="saving"
      size="xl"
      class="h-12 self-start"
    />
  </form>
</template>
