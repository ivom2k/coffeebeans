<script setup lang="ts">
import type { GtinOwner } from '#shared/types/catalogue';

// The bags a coffee is sold in, each with its barcode checked as it is typed, including against
// the other rows. A blank barcode is allowed: the bag may be entered before its code is known, so
// a blank row shows no status at all.
const rows = defineModel<PackageRow[]>({ required: true });
const props = defineProps<{
  // The problems the form shows now. A field left with one shows it from then on.
  problems: readonly CoffeeFormField[];
  // Codes the server found on other coffees.
  taken: readonly GtinOwner[];
}>();
const emit = defineEmits<{ left: [fields: readonly CoffeeFormField[]] }>();

const { t } = useI18n();
const { announce } = useOutcomeAnnouncer();
const { whenLeft } = useFieldLeft();
const id = useId();
const root = useTemplateRef('root');

type RowView = { row: PackageRow; number: number; sizeWrong: boolean; gtin: { text: string; tone: 'success' | 'error' | 'muted' } | null };

const views = computed((): readonly RowView[] => {
  const statuses = packageGtinStatuses(rows.value.map(row => row.gtin));
  return rows.value.map((row, index) => {
    const status = statuses[index] ?? 'EMPTY';
    const owner = gtinOwnerOf(row.gtin, props.taken);
    const base = { row, number: index + 1, sizeWrong: props.problems.includes(`size-${row.key}`) };
    if (owner) {
      return { ...base, gtin: { text: t('catalogue.gtinTaken', { gtin: owner.gtin, coffee: owner.coffeeName }), tone: 'error' } };
    }
    if (status === 'EMPTY') {
      return { ...base, gtin: null };
    }
    // Grey while the code is being typed: the first of 13 digits isn't a wrong length yet.
    const wrongTone = props.problems.includes(`gtin-${row.key}`) ? 'error' : 'muted';
    return { ...base, gtin: { text: t(`catalogue.gtinStatus.${status}`), tone: status === 'OK' ? 'success' : wrongTone } };
  });
});
const toneClass = { success: 'text-success', error: 'text-error', muted: 'text-muted' } as const;

const update = (key: number, changes: Partial<PackageRow>) => {
  rows.value = rows.value.map(row => (row.key === key ? { ...row, ...changes } : row));
};
const isWrong = (field: CoffeeFormField) => props.problems.includes(field);
const leaveSize = (key: number, field: EventTarget | null) => {
  whenLeft(`size-${key}`, () => document.activeElement === field, async () => {
    emit('left', [`size-${key}`]);
    await nextTick();
    if (isWrong(`size-${key}`)) {
      void announce(t('catalogue.sizeMissing'));
    }
  });
};
// A right code is said too: the admin copies it digit by digit from the bag.
const leaveGtin = (key: number, field: EventTarget | null) => {
  whenLeft(`gtin-${key}`, () => document.activeElement === field, async () => {
    emit('left', [`gtin-${key}`]);
    await nextTick();
    const view = views.value.find(({ row }) => row.key === key);
    if (view?.gtin) {
      void announce(t('catalogue.gtinOutcome', { number: view.number, status: view.gtin.text }));
    }
  });
};

// Focus goes where the admin types next.
const add = async () => {
  const key = nextRowKey();
  rows.value = [...rows.value, { key, sizeG: '', gtin: '' }];
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[name="size-${key}"]`)?.focus();
};
// The row takes its button and focus with it; the button that adds one is always there. Not on to
// the next row's button, where a second press would remove another package.
const remove = async (key: number, number: number) => {
  rows.value = rows.value.filter(row => row.key !== key);
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-add]')?.focus();
  void announce(t('catalogue.removed', { name: t('catalogue.packageNumber', { number }) }));
};
</script>

<template>
  <section
    ref="root"
    class="flex flex-col gap-3 rounded-lg bg-default p-5 ring ring-default ring-inset lg:p-6"
  >
    <h2 class="text-[17px] font-bold text-highlighted">
      {{ $t('catalogue.packages') }}
    </h2>
    <div v-if="rows.length > 0">
      <!-- The canvas's column heads. Hidden from screen readers: each input's aria-label already
           holds the same words, which would otherwise be read twice. -->
      <div
        aria-hidden="true"
        class="flex gap-2 text-[13px] font-semibold text-muted"
      >
        <span class="w-22 shrink-0">{{ $t('catalogue.size') }}</span>
        <span>{{ $t('catalogue.gtin') }}</span>
      </div>
      <ul class="flex flex-col">
        <li
          v-for="{ row, number, sizeWrong, gtin } in views"
          :key="row.key"
          class="flex flex-col gap-1 border-b border-muted py-2 last:border-b-0"
        >
          <!-- On a 375 px screen the barcode needs about 140 px for 13 digits at 16 px, a size
               that can't shrink: iOS zooms into any input set smaller when it gets focus. So the
               size field is just wide enough for "10000", and its trailing padding, sized for an
               icon by default, is cut to fit a "g"; and the remove button reaches into the card's
               padding. -->
          <div class="flex items-start gap-2">
            <UInput
              :model-value="row.sizeG"
              :name="`size-${row.key}`"
              :aria-label="$t('catalogue.sizeLabel', { number })"
              :aria-invalid="sizeWrong"
              :aria-describedby="sizeWrong ? `${id}-size-${row.key}` : undefined"
              :color="sizeWrong ? 'error' : undefined"
              :highlight="sizeWrong"
              required
              inputmode="numeric"
              autocomplete="off"
              enterkeyhint="send"
              size="lg"
              class="w-22 shrink-0"
              :ui="{ base: 'min-h-11 pe-7 text-right', trailing: 'pointer-events-none' }"
              @update:model-value="value => update(row.key, { sizeG: String(value) })"
              @change="event => leaveSize(row.key, event.target)"
            >
              <template #trailing>
                <span class="text-sm text-muted">g</span>
              </template>
            </UInput>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <UInput
                :model-value="row.gtin"
                :name="`gtin-${row.key}`"
                :aria-label="$t('catalogue.gtinLabel', { number })"
                :aria-invalid="gtin?.tone === 'error'"
                :aria-describedby="gtin ? `${id}-gtin-${row.key}` : undefined"
                :color="gtin?.tone === 'error' ? 'error' : undefined"
                :highlight="gtin?.tone === 'error'"
                inputmode="numeric"
                autocomplete="off"
                enterkeyhint="send"
                size="lg"
                class="w-full max-w-60"
                :ui="{ base: 'min-h-11 px-2.5 tabular-nums' }"
                @update:model-value="value => update(row.key, { gtin: String(value) })"
                @change="event => leaveGtin(row.key, event.target)"
              />
              <span
                v-if="gtin"
                :id="`${id}-gtin-${row.key}`"
                :class="['text-sm font-semibold', toneClass[gtin.tone]]"
              >{{ gtin.text }}</span>
            </div>
            <UButton
              icon="i-lucide-x"
              :aria-label="$t('catalogue.removePackage', { number })"
              color="neutral"
              variant="ghost"
              size="lg"
              class="-me-2 size-11 shrink-0 justify-center"
              @click="remove(row.key, number)"
            />
          </div>
          <p
            v-if="sizeWrong"
            :id="`${id}-size-${row.key}`"
            class="text-sm text-error"
          >
            {{ $t('catalogue.sizeMissing') }}
          </p>
        </li>
      </ul>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton
        v-if="rows.length < maxPackages"
        data-add
        icon="i-lucide-plus"
        :label="$t('catalogue.addPackage')"
        variant="link"
        class="min-h-11 px-0"
        @click="add"
      />
      <span class="text-[13px] text-muted">{{ $t('catalogue.gtinHint') }}</span>
    </div>
  </section>
</template>
