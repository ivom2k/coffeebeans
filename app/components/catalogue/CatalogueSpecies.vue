<script setup lang="ts">
import { speciesCodes, type SpeciesCode } from '#shared/types/catalogue';

// The blend as the bag declares it. Percentages are optional ("Arabica & Robusta"); once every
// species has one, they must add up to 100, the same rule the server applies (speciesShare).
const rows = defineModel<SpeciesRow[]>({ required: true });
// The problems the form shows now. A field left with one shows it from then on.
const props = defineProps<{ problems: readonly CoffeeFormField[] }>();
const emit = defineEmits<{ left: [fields: readonly CoffeeFormField[]] }>();

const { t } = useI18n();
const { announce } = useOutcomeAnnouncer();
const { whenLeft } = useFieldLeft();
const id = useId();
const root = useTemplateRef('root');

const share = computed(() => speciesShare(speciesPercentages(rows.value)));
const total = computed(() => {
  if (!share.value.allQuantified) {
    return null;
  }
  return t(share.value.valid ? 'catalogue.speciesTotal' : 'catalogue.speciesTotalWrong', { total: share.value.total });
});
const totalWrong = computed(() => props.problems.includes('speciesTotal'));
const isWrong = (key: number) => props.problems.includes(`percentage-${key}`);
const describedBy = (key: number) => [
  ...(isWrong(key) ? [`${id}-${key}`] : []),
  ...(total.value === null ? [] : [`${id}-total`]),
].join(' ') || undefined;

// Focus goes where the admin types next. The menu would put it back on its button, which is gone
// once every species is on the list.
let added: number | null = null;
const add = (code: SpeciesCode) => {
  added = nextRowKey();
  rows.value = [...rows.value, { key: added, code, percentage: '' }];
};
const focusAdded = (event: Event) => {
  const field = added === null ? null : root.value?.querySelector<HTMLElement>(`[name="percentage-${added}"]`);
  added = null;
  if (field) {
    event.preventDefault();
    field.focus();
  }
};
const addItems = computed(() => speciesCodes
  .filter(code => !rows.value.some(row => row.code === code))
  .map(code => ({ label: t(`species.${code}`), onSelect: () => add(code) })));

const update = (key: number, percentage: string) => {
  rows.value = rows.value.map(row => (row.key === key ? { ...row, percentage } : row));
};
// The total counts only once the admin has left the whole blend: 70 % for the first species isn't
// wrong while the second is still to come. Its menu opens outside the blend, but is part of it.
const isInBlend = () => root.value?.contains(document.activeElement) === true
  || root.value?.querySelector('[data-add][aria-expanded="true"]') !== null;
const settleTotal = () => {
  whenLeft('total', isInBlend, async () => {
    emit('left', ['speciesTotal']);
    if (total.value !== null) {
      await announce(total.value);
    }
  });
};
const leave = (key: number, field: EventTarget | null) => {
  whenLeft(`percentage-${key}`, () => document.activeElement === field, async () => {
    emit('left', [`percentage-${key}`]);
    await nextTick();
    if (isWrong(key)) {
      void announce(t('catalogue.percentageInvalid'));
    }
  });
  settleTotal();
};

// The row takes its button and focus with it; the button that adds one is always there afterwards.
const remove = async ({ key, code }: SpeciesRow) => {
  rows.value = rows.value.filter(row => row.key !== key);
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-add]')?.focus();
  void announce(t('catalogue.removed', { name: t(`species.${code}`) }));
  settleTotal();
};
</script>

<template>
  <div
    ref="root"
    class="flex min-w-0 flex-1 basis-70 flex-col gap-2.5"
  >
    <h2 class="text-[17px] font-bold text-highlighted">
      {{ $t('catalogue.composition') }}
    </h2>
    <div
      v-for="row in rows"
      :key="row.key"
      class="flex flex-col gap-1"
    >
      <div class="flex items-center gap-2">
        <span class="flex-1 first-letter:uppercase">{{ $t(`species.${row.code}`) }}</span>
        <UInput
          :model-value="row.percentage"
          :name="`percentage-${row.key}`"
          :aria-label="$t('catalogue.percentageLabel', { species: $t(`species.${row.code}`) })"
          :aria-invalid="isWrong(row.key) || totalWrong"
          :aria-describedby="describedBy(row.key)"
          :color="isWrong(row.key) || totalWrong ? 'error' : undefined"
          :highlight="isWrong(row.key) || totalWrong"
          inputmode="numeric"
          autocomplete="off"
          enterkeyhint="send"
          size="lg"
          class="w-20"
          :ui="{ base: 'min-h-11 text-right', trailing: 'pointer-events-none' }"
          @update:model-value="value => update(row.key, String(value))"
          @change="event => leave(row.key, event.target)"
        >
          <template #trailing>
            <span class="text-sm text-muted">%</span>
          </template>
        </UInput>
        <UButton
          icon="i-lucide-x"
          :aria-label="$t('catalogue.removeSpecies', { species: $t(`species.${row.code}`) })"
          color="neutral"
          variant="ghost"
          size="lg"
          class="size-11 justify-center"
          @click="remove(row)"
        />
      </div>
      <p
        v-if="isWrong(row.key)"
        :id="`${id}-${row.key}`"
        class="text-sm text-error"
      >
        {{ $t('catalogue.percentageInvalid') }}
      </p>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UDropdownMenu
        v-if="addItems.length > 0"
        :items="addItems"
        :content="{ onCloseAutoFocus: focusAdded }"
      >
        <UButton
          data-add
          icon="i-lucide-plus"
          :label="$t('catalogue.addSpecies')"
          variant="link"
          class="min-h-11 px-0"
        />
      </UDropdownMenu>
      <!-- Grey while a number is being typed: "7" on the way to 70 isn't a mistake yet. -->
      <span
        v-if="total !== null"
        :id="`${id}-total`"
        :class="['text-sm font-semibold', { 'text-success': share.valid, 'text-error': totalWrong, 'text-muted': !share.valid && !totalWrong }]"
      >
        {{ total }}
      </span>
    </div>
  </div>
</template>
