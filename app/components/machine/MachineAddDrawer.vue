<script setup lang="ts">
import type { Ref } from 'vue';
import { useFilter } from 'reka-ui';
import type { MachineModelRef, MyMachine } from '#shared/types/machine';

// The only place the whole catalogue appears; the rating form offers just the user's own
// machines (decisions log §3).
const open = defineModel<boolean>('open', { required: true });
// `added` as soon as it is saved, `settled` once the sheet is gone as well and focus can move.
const emit = defineEmits<{ added: [machine: MyMachine]; settled: [] }>();

const { t } = useI18n();
const toast = useToast();
const { announce } = useOutcomeAnnouncer();
const { add } = useMyMachineActions();

const { data: catalogue, status, execute } = useFetch('/api/machines', {
  key: 'machine-catalogue',
  server: false,
  immediate: false,
  default: (): MachineModelRef[] => [],
});

const modelId: Ref<number | undefined> = shallowRef(undefined);
const nickname: Ref<string> = shallowRef('');
const searchTerm: Ref<string> = shallowRef('');
const saving: Ref<boolean> = shallowRef(false);
const missing: Ref<boolean> = shallowRef(false);
const failure: Ref<string | null> = shallowRef(null);
const pickerLabelId = useId();
const pickerId = useId();
const form = useTemplateRef('form');
const sheet = useTemplateRef('sheet');

watch(modelId, () => {
  missing.value = false;
});

// Loaded on the first open, since most visits to the account page add no machine, and again on the
// next one if that failed.
watch(open, (isOpen) => {
  missing.value = false;
  failure.value = null;
  if (isOpen && (status.value === 'idle' || status.value === 'error')) {
    execute();
  }
}, { immediate: true });

const selected = computed(() => catalogue.value.find(model => model.modelId === modelId.value));

// Every typed word must match, so "veskimees 300" finds Veskimees VM 300. Nuxt UI's own filter
// looks for the whole term in one field. Accents and case are ignored, as in search.
const { contains } = useFilter({ sensitivity: 'base' });

// One shape for the manufacturer headings and the models, which is what lets the menu take
// `value` as its value key.
type PickerItem = { type?: 'label'; label: string; value?: number; description?: string };

const items = computed((): PickerItem[][] => {
  const words = searchTerm.value.trim().split(/\s+/).filter(word => word !== '');
  const found = catalogue.value.filter(model =>
    words.every(word => contains(`${model.manufacturerName} ${model.modelName}`, word)));
  const manufacturers = [...new Set(found.map(model => model.manufacturerName))];
  return manufacturers.map(manufacturer => [
    { type: 'label', label: manufacturer },
    ...found
      .filter(model => model.manufacturerName === manufacturer)
      .map(model => ({ label: model.modelName, value: model.modelId, description: t(`machineKind.${model.kind}`) })),
  ]);
});

const submit = async () => {
  failure.value = null;
  if (modelId.value === undefined) {
    missing.value = true;
    await nextTick();
    form.value?.querySelector('button')?.focus();
    return;
  }
  const sent = { machineModelId: modelId.value, nickname: nickname.value };
  saving.value = true;
  try {
    const machine = await add(sent);
    emit('added', machine);
    const outcome = t('machine.added', { name: `${machine.manufacturerName} ${machine.modelName}` });
    nickname.value = '';
    // Another machine picked meanwhile is a new, unsent one: it stays, and so does the sheet.
    if (modelId.value !== sent.machineModelId) {
      toast.add({ title: outcome, color: 'success', icon: 'i-lucide-check' });
      return;
    }
    modelId.value = undefined;
    open.value = false;
    sheet.value?.whenClosed(() => {
      emit('settled');
      void announce(outcome);
    });
  } catch (error) {
    // A full account answers 409. "Try again" would be wrong there: only removing a machine helps.
    failure.value = statusCodeOf(error) === 409
      ? t('machine.limitReached', maxMachinesPerAccount)
      : t('machine.saveFailed');
    // Closed while the machine was on its way: the sheet's own message is out of sight.
    if (!open.value) {
      toast.add({ title: failure.value, color: 'error', icon: 'i-lucide-circle-alert' });
    }
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <SiteSheet
    ref="sheet"
    v-model:open="open"
    :title="$t('machine.add')"
    :description="$t('machine.addLead')"
  >
    <form
      ref="form"
      class="flex flex-col gap-5"
      novalidate
      @submit.prevent="submit"
    >
      <UFormField :error="missing ? $t('machine.modelMissing') : undefined">
        <template #label>
          <span :id="pickerLabelId">{{ $t('machine.model') }}</span>
        </template>
        <!-- Named by its label and its own text: by the label alone, a screen reader would never
             say which machine is chosen. -->
        <USelectMenu
          :id="pickerId"
          v-model="modelId"
          v-model:search-term="searchTerm"
          :aria-labelledby="`${pickerLabelId} ${pickerId}`"
          :items="items"
          value-key="value"
          ignore-filter
          :loading="status === 'pending'"
          :placeholder="$t('machine.modelPlaceholder')"
          :search-input="{ placeholder: $t('machine.search'), ...codeInput }"
          size="xl"
          class="h-13 w-full"
        >
          <template
            v-if="selected"
            #default
          >
            {{ selected.manufacturerName }} {{ selected.modelName }}
          </template>
          <template #empty>
            {{ status === 'error' ? $t('machine.catalogueFailed') : $t('machine.noMatch') }}
          </template>
        </USelectMenu>
      </UFormField>
      <MachineNicknameField
        v-model="nickname"
        :readonly="saving"
      />
      <p
        v-if="failure"
        role="alert"
        class="text-sm text-error"
      >
        {{ failure }}
      </p>
      <SiteSubmitButton
        :label="$t('machine.add')"
        :sending="saving"
      />
    </form>
  </SiteSheet>
</template>
