<script setup lang="ts">
import type { Ref } from 'vue';
import type { BrandOption, CoffeeConflict, CoffeeEditorInput, CoffeeStatus, GtinOwner } from '#shared/types/catalogue';

// The coffee editor from the UI canvas (Admin-kohv). Its state starts from `initial`, which the
// page loads once: an existing coffee, an empty one, or one pre-filled from a suggestion. It
// checks what it can as the admin types, with the same rules the server applies, and emits the
// whole coffee; the page saves it and passes back any conflict the database reported.
const props = defineProps<{
  initial: CoffeeDraft;
  // The status stored now, which decides whether Mustand is still offered; null for a new coffee.
  savedStatus: CoffeeStatus | null;
  brands: readonly BrandOption[];
  saving: boolean;
  conflict: CoffeeConflict | null;
}>();
// `attempt` is every press of the button, whether the form can go or not: an old failure goes then.
const emit = defineEmits<{ attempt: []; submit: [input: CoffeeEditorInput]; cancel: [] }>();

const { t } = useI18n();

const brandId: Ref<number | undefined> = shallowRef(props.initial.brandId ?? undefined);
const name: Ref<string> = shallowRef(props.initial.name);
const slug: Ref<string> = shallowRef(props.initial.slug);
// A saved coffee's slug changes only by hand: renaming a public one adds a redirect.
const slugEditedByHand: Ref<boolean> = shallowRef(props.initial.slug !== '');
const status: Ref<CoffeeStatus | null> = shallowRef(props.initial.status);
const roastLevel: Ref<number | null> = shallowRef(props.initial.roastLevel);
const packages: Ref<PackageRow[]> = ref(toPackageRows(props.initial.packages));
const species: Ref<SpeciesRow[]> = ref(toSpeciesRows(props.initial.species));
const origins: Ref<string[]> = ref([...props.initial.origins]);
const description: Ref<string> = shallowRef(props.initial.descriptions.et ?? '');
const form = useTemplateRef('form');

const brandSlug = computed(() => props.brands.find(brand => brand.id === brandId.value)?.slug ?? null);
watch([brandSlug, name], () => {
  slug.value = suggestedSlug({ brandSlug: brandSlug.value, name: name.value, current: slug.value, editedByHand: slugEditedByHand.value, maxLength: maxSlugLength.coffee });
});
const editSlug = (value: string | number) => {
  slug.value = String(value);
  slugEditedByHand.value = slug.value !== '';
};

const statusOptions = computed(() => allowedStatuses(props.savedStatus).map(value => ({ value, label: t(`catalogue.status.${value}`) })));
const roastOptions = [1, 2, 3, 4, 5].map(level => ({ value: level, label: String(level) }));
const showsRedirectHint = computed(() => props.savedStatus !== null && props.savedStatus !== 'DRAFT');

// The status is always chosen; only the server can refuse it.
type Field = CoffeeFormField | 'status';

const selectorOf = (field: Field): string => {
  switch (field) {
    case 'status':
      return '[data-field="status"] [aria-checked="true"]';
    case 'brand':
      return '[data-field="brand"] button';
    case 'speciesTotal':
      return '[name^="percentage-"]';
    default:
      return `[name="${field}"]`;
  }
};

const { shown, stopped, show, check, refuse } = useFormProblems<Field>({
  problems: () => coffeeProblems({
    brandId: brandId.value, name: name.value, slug: slug.value, species: species.value, packages: packages.value,
  }),
  fieldOf: field => form.value?.querySelector<HTMLElement>(selectorOf(field)),
});
const shownInRows = computed(() => shown.value.filter(field => field !== 'status'));

// A refused value shows its message until it changes. A taken barcode needs no watcher: its message
// belongs to whichever row holds that code.
const conflict: Ref<CoffeeConflict | null> = shallowRef(props.conflict);
const forget = (reason: CoffeeConflict['reason']) => () => {
  if (conflict.value?.reason === reason) {
    conflict.value = null;
  }
};
watch([brandId, name], forget('nameTaken'));
watch(slug, forget('slugTaken'));
watch(status, forget('cannotUnpublish'));
const takenGtins = computed(() => (conflict.value?.reason === 'gtinTaken' ? conflict.value.gtins : []));
// Taken codes no row holds any more, changed while the save was on its way: said beside the button.
const unplacedGtins: Ref<readonly GtinOwner[]> = shallowRef([]);
watch(packages, () => {
  unplacedGtins.value = [];
}, { deep: true });

// Where the server's refusal shows.
const conflictField = (refusal: CoffeeConflict): Field | undefined => {
  switch (refusal.reason) {
    case 'nameTaken':
      return 'name';
    case 'slugTaken':
      return 'slug';
    case 'cannotUnpublish':
      return 'status';
    case 'gtinTaken': {
      const row = packages.value.find(({ gtin }) => gtinOwnerOf(gtin, refusal.gtins) !== undefined);
      return row && `gtin-${row.key}`;
    }
  }
};
watch(() => props.conflict, async (refusal) => {
  conflict.value = refusal;
  unplacedGtins.value = refusal?.reason === 'gtinTaken'
    ? refusal.gtins.filter(owner => !packages.value.some(row => gtinOwnerOf(row.gtin, [owner])))
    : [];
  const field = refusal ? conflictField(refusal) : undefined;
  if (field) {
    await refuse(field);
  }
});

const errorIf = (isShown: boolean, message: string) => (isShown ? message : undefined);
const errors = computed(() => ({
  status: errorIf(conflict.value?.reason === 'cannotUnpublish', t('catalogue.cannotUnpublish')),
  brand: errorIf(shown.value.includes('brand'), t('catalogue.brandMissing')),
  name: conflict.value?.reason === 'nameTaken'
    ? t('catalogue.nameTaken')
    : errorIf(shown.value.includes('name'), t('catalogue.nameMissing')),
  slug: conflict.value?.reason === 'slugTaken'
    ? t('catalogue.slugTaken')
    : errorIf(shown.value.includes('slug'), t('catalogue.slugInvalid')),
}));

const submit = async () => {
  emit('attempt');
  if (!await check() || brandId.value === undefined || status.value === null) {
    return;
  }
  emit('submit', {
    brandId: brandId.value,
    name: toSingleLine(name.value),
    slug: slug.value,
    status: status.value,
    roastLevel: roastLevel.value,
    packages: packages.value.map(row => ({ sizeG: wholeNumber(row.sizeG) ?? 0, gtin: row.gtin.trim() || null })),
    species: speciesPercentages(species.value),
    origins: [...origins.value],
    descriptions: { et: description.value.trim() || null },
  });
};

const statusLabelId = useId();
const statusErrorId = useId();
const roastLabelId = useId();
const roastHintId = useId();
</script>

<template>
  <form
    ref="form"
    class="flex flex-col gap-5"
    novalidate
    @submit.prevent="submit"
  >
    <div
      data-field="status"
      class="flex flex-col gap-1.5"
    >
      <span
        :id="statusLabelId"
        class="text-sm font-semibold text-default"
      >{{ $t('catalogue.statusLabel') }}</span>
      <RatingSegmentControl
        v-model="status"
        :options="statusOptions"
        :labelled-by="statusLabelId"
        :described-by="errors.status ? statusErrorId : undefined"
        :clearable="false"
        variant="chips"
      />
      <!-- An alert as well as the group's description: not every screen reader reads a group's. -->
      <p
        v-if="errors.status"
        :id="statusErrorId"
        role="alert"
        class="text-sm text-error"
      >
        {{ errors.status }}
      </p>
    </div>

    <section class="grid gap-x-6 gap-y-5 rounded-lg bg-default p-5 ring ring-default ring-inset sm:grid-cols-2 lg:p-6">
      <CatalogueBrandPicker
        v-model="brandId"
        data-field="brand"
        :brands="brands"
        :error="errors.brand"
      />
      <UFormField
        :label="$t('catalogue.name')"
        name="name"
        :help="$t('catalogue.nameHint')"
        :error="errors.name"
        required
      >
        <UInput
          v-model="name"
          maxlength="150"
          required
          v-bind="nameInput"
          enterkeyhint="send"
          size="xl"
          class="w-full"
          :ui="{ base: 'min-h-11' }"
        />
      </UFormField>
      <UFormField
        :label="$t('catalogue.slug')"
        name="slug"
        :help="showsRedirectHint ? $t('catalogue.slugHint') : undefined"
        :error="errors.slug"
        required
      >
        <UInput
          :model-value="slug"
          :maxlength="maxSlugLength.coffee"
          required
          v-bind="codeInput"
          enterkeyhint="send"
          size="xl"
          class="w-full"
          :ui="{ base: 'min-h-11' }"
          @update:model-value="editSlug"
        />
      </UFormField>
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-3">
          <span
            :id="roastLabelId"
            class="text-sm font-medium text-default"
          >{{ $t('catalogue.roastLevel') }}</span>
          <!-- The negative margin keeps the row as low as its text, so nothing moves when it shows. -->
          <RatingClearButton
            v-model="roastLevel"
            :label="$t('catalogue.roastLevel')"
            :labelled-by="roastLabelId"
            class="-my-3"
          />
        </div>
        <RatingSegmentControl
          v-model="roastLevel"
          :options="roastOptions"
          :labelled-by="roastLabelId"
          :described-by="roastHintId"
        />
        <span
          :id="roastHintId"
          class="text-[13px] text-muted"
        >{{ $t('catalogue.roastHint') }}</span>
      </div>
    </section>

    <section class="flex flex-wrap gap-x-10 gap-y-6 rounded-lg bg-default p-5 ring ring-default ring-inset lg:p-6">
      <CatalogueSpecies
        v-model="species"
        :problems="shownInRows"
        @left="show"
      />
      <CatalogueOrigins v-model="origins" />
    </section>

    <CataloguePackages
      v-model="packages"
      :problems="shownInRows"
      :taken="takenGtins"
      @left="show"
    />

    <section class="flex flex-col gap-3 rounded-lg bg-default p-5 ring ring-default ring-inset lg:p-6">
      <h2 class="text-[17px] font-bold text-highlighted">
        {{ $t('catalogue.description') }}
      </h2>
      <UTextarea
        v-model="description"
        name="description"
        :aria-label="$t('catalogue.descriptionLabel')"
        :rows="4"
        maxlength="2000"
        autoresize
        size="xl"
        class="w-full"
      />
    </section>

    <slot name="photo" />

    <!-- What stopped the last save, on lines of its own above the buttons, which so stay in place.
         The first isn't an alert: focus is on the first field, and its own message is read. -->
    <p
      v-if="stopped"
      class="text-sm text-error sm:text-end"
    >
      {{ $t('catalogue.fixErrors') }}
    </p>
    <p
      v-for="owner in unplacedGtins"
      :key="owner.gtin"
      role="alert"
      class="text-sm text-error sm:text-end"
    >
      {{ $t('catalogue.gtinTaken', { gtin: owner.gtin, coffee: owner.coffeeName }) }}
    </p>
    <slot name="failure" />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="text-sm text-muted">
        <slot name="review" />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :label="$t('catalogue.cancel')"
          color="neutral"
          variant="outline"
          size="xl"
          class="h-12"
          @click="emit('cancel')"
        />
        <SiteSubmitButton
          :label="$t('catalogue.save')"
          :sending="saving"
          :block="false"
          class="h-12 text-base"
        />
      </div>
    </div>
  </form>
</template>
