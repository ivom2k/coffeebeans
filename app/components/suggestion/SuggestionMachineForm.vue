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
  failed: boolean;
}>();
const emit = defineEmits<{ attempt: []; submit: [input: MachineCatalogueInput] }>();

const { t } = useI18n();
const id = useId();
// Fetched when the form opens, so a coffee suggestion never asks for them.
const { manufacturers } = useManufacturers();

const findSameManufacturer = () => manufacturers.value.find(maker => maker.slug === toSlug(props.details.manufacturer));

const suggest = (name: string, current: string, editedByHand: boolean) =>
  suggestedSlug({ brandSlug: null, name, current, editedByHand, maxLength: maxSlugLength.machine });

// Either one from the list or a new one; the picker's two ways to add switch to the new one. What
// each holds stays while the other shows, so switching back and forth loses nothing.
const manufacturerId: Ref<number | undefined> = shallowRef(findSameManufacturer()?.id);
const creating: Ref<boolean> = shallowRef(manufacturerId.value === undefined && props.details.manufacturer !== '');
const newName: Ref<string> = shallowRef(props.details.manufacturer);
const newSlug: Ref<string> = shallowRef(suggest(props.details.manufacturer, '', false));
const newSlugByHand: Ref<boolean> = shallowRef(false);
const modelName: Ref<string> = shallowRef(props.details.model);
const modelSlug: Ref<string> = shallowRef(suggest(props.details.model, '', false));
const modelSlugByHand: Ref<boolean> = shallowRef(false);
const kind: Ref<MachineKind | undefined> = shallowRef(props.details.kind ?? undefined);
const form = useTemplateRef('form');

// The list may arrive after the form: pick the same manufacturer once it does, unless the admin
// has already chosen, or is at work on a new one, whose fields would go from under their hands.
const isAtNewOne = () => creating.value && (
  newName.value !== props.details.manufacturer
  || newSlugByHand.value
  || (['newName', 'newSlug'] as const).some(field => fieldOf(field) === document.activeElement)
);
watch(manufacturers, () => {
  const same = findSameManufacturer();
  if (same && manufacturerId.value === undefined && !isAtNewOne()) {
    manufacturerId.value = same.id;
    creating.value = false;
  }
});

watch(newName, (value) => {
  newSlug.value = suggest(value, newSlug.value, newSlugByHand.value);
});
watch(modelName, (value) => {
  modelSlug.value = suggest(value, modelSlug.value, modelSlugByHand.value);
});

const manufacturerItems = computed(() => manufacturers.value.map(maker => ({ label: maker.name, value: maker.id })));
const kindItems = computed(() => (['AUTOMATIC', 'PORTAFILTER'] as const).map(value => ({ value, label: t(`machineKind.${value}`) })));

// Each way of naming the manufacturer replaces the other on the form, and the control that had
// focus with it, so focus moves to what took its place.
const showNew = async () => {
  creating.value = true;
  await nextTick();
  fieldOf('newName')?.focus();
};

const startCreating = (typed: string) => {
  newName.value = typed.trim().slice(0, 100);
  newSlug.value = suggest(newName.value, '', false);
  newSlugByHand.value = false;
  return showNew();
};

// The button under the picker brings back what stood in the fields before, at first the name the
// user suggested. If the list has that one already, they start empty.
const startAdding = () => {
  const isListed = manufacturers.value.some(maker => maker.slug === toSlug(newName.value));
  return isListed ? startCreating('') : showNew();
};

const pickExisting = async () => {
  creating.value = false;
  await nextTick();
  fieldOf('manufacturer')?.focus();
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

const fields = ['manufacturer', 'newName', 'newSlug', 'modelName', 'modelSlug', 'kind'] as const;
type Field = (typeof fields)[number];

const fieldOf = (field: Field) =>
  form.value?.querySelector<HTMLElement>(`[data-field="${field}"] :is(input, button)`);
const { shown, check, refuse } = useFormProblems<Field>({
  problems: () => {
    const isProblem: Readonly<Record<Field, boolean>> = {
      manufacturer: !creating.value && manufacturerId.value === undefined,
      newName: creating.value && newName.value.trim() === '',
      newSlug: creating.value && !slugPattern.test(newSlug.value),
      modelName: modelName.value.trim() === '',
      modelSlug: !slugPattern.test(modelSlug.value),
      kind: kind.value === undefined,
    };
    return fields.filter(field => isProblem[field]);
  },
  fieldOf,
});

const conflictFields: Readonly<Record<MachineCatalogueConflict['reason'], Field>> = {
  manufacturerNameTaken: 'newName', manufacturerSlugTaken: 'newSlug', modelNameTaken: 'modelName', modelSlugTaken: 'modelSlug',
};
const errorOf = (field: Field, message: string): string | undefined => {
  if (conflict.value && conflictFields[conflict.value.reason] === field) {
    return t(`suggestionQueue.machine.${conflict.value.reason}`);
  }
  return shown.value.includes(field) ? message : undefined;
};
const errors = computed((): Readonly<Record<Field, string | undefined>> => ({
  manufacturer: errorOf('manufacturer', t('suggestionQueue.machine.required')),
  newName: errorOf('newName', t('suggestionQueue.machine.required')),
  newSlug: errorOf('newSlug', t('catalogue.slugInvalid')),
  modelName: errorOf('modelName', t('suggestionQueue.machine.required')),
  modelSlug: errorOf('modelSlug', t('catalogue.slugInvalid')),
  kind: errorOf('kind', t('suggestionQueue.machine.required')),
}));

const manufacturerOf = (): MachineCatalogueInput['manufacturer'] | null => {
  if (creating.value) {
    return { name: toSingleLine(newName.value), slug: newSlug.value };
  }
  return manufacturerId.value === undefined ? null : { id: manufacturerId.value };
};

const submit = async () => {
  emit('attempt');
  const allRight = await check();
  const manufacturer = manufacturerOf();
  if (allRight && manufacturer !== null && kind.value !== undefined) {
    emit('submit', { manufacturer, name: toSingleLine(modelName.value), slug: modelSlug.value, kind: kind.value });
  }
};

watch(() => props.conflict, async (value) => {
  conflict.value = value;
  if (value) {
    await refuse(conflictFields[value.reason]);
  }
});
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

    <SitePicker
      v-if="!creating"
      v-model="manufacturerId"
      data-field="manufacturer"
      :label="$t('suggestionQueue.machine.manufacturer')"
      :items="manufacturerItems"
      :placeholder="$t('suggestionQueue.machine.manufacturerPlaceholder')"
      :search-placeholder="$t('suggestionQueue.machine.manufacturerSearch')"
      :create-label="name => $t('suggestionQueue.machine.manufacturerCreate', { name })"
      :add-label="$t('suggestionQueue.machine.manufacturerAdd')"
      :error="errors.manufacturer"
      required
      size="lg"
      @create="startCreating"
      @add="startAdding"
    />

    <!-- The edge is on a box around the fieldset: WebKit draws a fieldset's legend across its edge. -->
    <div
      v-else
      class="rounded-md bg-default p-3 ring ring-default ring-inset"
    >
      <fieldset class="flex flex-col gap-3">
        <legend class="mb-3 text-sm font-semibold text-highlighted">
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
              name="manufacturer-name"
              maxlength="100"
              required
              v-bind="nameInput"
              enterkeyhint="send"
              size="xl"
              class="w-full"
              :ui="{ base: 'min-h-11' }"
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
              name="manufacturer-slug"
              :maxlength="maxSlugLength.machine"
              required
              v-bind="codeInput"
              enterkeyhint="send"
              size="xl"
              class="w-full"
              :ui="{ base: 'min-h-11' }"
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
    </div>

    <div data-field="modelName">
      <UFormField
        :label="$t('suggestionQueue.machine.model')"
        :error="errors.modelName"
        required
        size="lg"
      >
        <UInput
          v-model="modelName"
          name="model-name"
          maxlength="100"
          required
          v-bind="nameInput"
          enterkeyhint="send"
          size="xl"
          class="w-full"
          :ui="{ base: 'min-h-11' }"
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
          name="model-slug"
          :maxlength="maxSlugLength.machine"
          required
          v-bind="codeInput"
          enterkeyhint="send"
          size="xl"
          class="w-full"
          :ui="{ base: 'min-h-11' }"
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
          :ui="{ legend: 'mb-2 text-sm font-semibold text-highlighted', item: 'min-h-11 items-center' }"
        />
        <!-- An alert as well as the group's description: not every screen reader reads a group's. -->
        <template
          v-if="errors.kind"
          #error
        >
          <span role="alert">{{ errors.kind }}</span>
        </template>
      </UFormField>
    </div>

    <p
      v-if="failed"
      role="alert"
      class="text-sm text-error"
    >
      {{ $t('suggestionQueue.failed') }}
    </p>
    <SiteSubmitButton
      :label="$t('suggestionQueue.machine.save')"
      :sending="saving"
      :block="false"
      class="h-12 self-start text-base"
    />
  </form>
</template>
