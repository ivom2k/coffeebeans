<script setup lang="ts">
import type { BrandHit, SearchResponse } from '#shared/types/search';

definePageMeta({
  // An empty search means "show me everything", and that is the ranked list. The search
  // field sends it there itself; this catches the browser's own submit of the form, before
  // hydration or without JavaScript, and a hand-typed /otsing.
  middleware: (to) => {
    const q = typeof to.query.q === 'string' ? to.query.q.trim() : '';
    if (!q) {
      return navigateTo(useLocalePath()('/'));
    }
  },
});

const { t } = useI18n();
const route = useRoute();
const nuxtApp = useNuxtApp();
const { announce } = useOutcomeAnnouncer();
const { countryName, formatPackageSize } = useFormatters();

// Search results aren't landing pages, and every query would be its own thin page.
useRobotsRule(false);
useSeoMeta({ title: () => t('search.title') });

const q = computed(() => (typeof route.query.q === 'string' ? route.query.q.trim() : ''));
const searchable = computed(() => q.value.length >= 2);

// The explicit type stops TypeScript from inferring it through Nitro's route typing,
// which overflows its recursion limit here.
const { data, error } = await useAsyncData(
  'search',
  () => (searchable.value ? $fetch<SearchResponse>('/api/search', { query: { q: q.value } }) : Promise.resolve(null)),
  { watch: [q] },
);

const resultCount = computed(() =>
  data.value?.kind === 'text' ? data.value.brands.length + data.value.coffees.length : 0);

// What a screen reader says once a search has answered: the page itself changes silently.
// A failure needs nothing here, since its message is an alert.
const outcome = computed(() => {
  if (!searchable.value) {
    return t('search.tooShort');
  }
  switch (data.value?.kind) {
    case 'text':
      return resultCount.value > 0
        ? t('search.resultCount', { count: resultCount.value, query: q.value }, resultCount.value)
        : t('search.noResultsTitle', { query: q.value });
    case 'gtin':
      return data.value.coffee ? t('search.foundByBarcode') : t('search.barcodeNotFoundTitle');
    case 'invalidGtin':
      return t('search.barcodeInvalidTitle', { query: q.value });
    default:
      return '';
  }
});

const announceOutcome = () => {
  if (outcome.value) {
    void announce(outcome.value);
  }
};

// Announced when new results arrive, not when the query changes, which would pair the new
// query with the old count. Never on the server, where the message would end up in the
// cached HTML.
watch(data, announceOutcome);

// Arriving from another page in the browser, the route announcer reads out the new title as
// the page renders. Said at the same moment, the outcome would land on top of it and a screen
// reader may drop one of them, so it follows a moment later. Not on a full page load, when
// the screen reader reads the page anyway.
const arrivedInBrowser = import.meta.client && !nuxtApp.isHydrating;
const outcomeAfterTitleMs = 500;
let arrivalAnnouncement: ReturnType<typeof setTimeout> | undefined;
onMounted(() => {
  if (arrivedInBrowser) {
    arrivalAnnouncement = setTimeout(announceOutcome, outcomeAfterTitleMs);
  }
});
onBeforeUnmount(() => clearTimeout(arrivalAnnouncement));

const brandMeta = (brand: BrandHit) => [
  brand.countryCode === null ? null : countryName(brand.countryCode),
  t('search.coffeeCount', brand.coffeeCount),
].filter(part => part !== null).join(' · ');
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <SiteBackLink />
    <h1 class="sr-only">
      {{ $t('search.title') }}
    </h1>
    <SearchField
      :initial-query="q"
      @resubmit="announceOutcome"
    />

    <p
      v-if="error"
      role="alert"
      class="text-error"
    >
      {{ $t('search.failed') }}
    </p>
    <p
      v-else-if="!searchable"
      class="text-muted"
    >
      {{ $t('search.tooShort') }}
    </p>

    <template v-else-if="data?.kind === 'text'">
      <template v-if="resultCount > 0">
        <p class="text-[15px] text-muted">
          {{ $t('search.resultCount', { count: resultCount, query: q }, resultCount) }}
        </p>
        <section
          v-if="data.brands.length > 0"
          aria-labelledby="brands-heading"
          class="flex flex-col gap-2"
        >
          <h2
            id="brands-heading"
            class="text-sm font-semibold tracking-[0.04em] text-muted uppercase"
          >
            {{ $t('search.brands', data.brands.length) }}
          </h2>
          <NuxtLinkLocale
            v-for="brand in data.brands"
            :key="brand.slug"
            :to="`/brand/${brand.slug}`"
            class="flex min-h-15 items-center justify-between gap-3 rounded-lg bg-default px-4 py-3 ring ring-default ring-inset transition-colors hover:bg-elevated/40"
          >
            <span class="flex flex-col gap-0.5">
              <span class="font-semibold text-highlighted">{{ brand.name }}</span>
              <span class="text-[13px] text-muted">{{ brandMeta(brand) }}</span>
            </span>
            <UIcon
              name="i-lucide-chevron-right"
              class="size-5 shrink-0 text-muted"
            />
          </NuxtLinkLocale>
        </section>
        <section
          v-if="data.coffees.length > 0"
          aria-labelledby="coffees-heading"
          class="flex flex-col gap-2"
        >
          <h2
            id="coffees-heading"
            class="mt-2 text-sm font-semibold tracking-[0.04em] text-muted uppercase"
          >
            {{ $t('search.coffees') }}
          </h2>
          <ul class="flex flex-col gap-2">
            <li
              v-for="coffee in data.coffees"
              :key="coffee.slug"
            >
              <CoffeeRow :coffee="coffee" />
            </li>
          </ul>
        </section>
      </template>
      <SearchEmpty
        v-else
        :title="$t('search.noResultsTitle', { query: q })"
        :hint="$t('search.noResultsHint')"
      />
    </template>

    <template v-else-if="data?.kind === 'gtin'">
      <template v-if="data.coffee">
        <p class="flex items-center gap-2 text-[15px] font-semibold text-success">
          <UIcon
            name="i-lucide-scan-barcode"
            class="size-5"
          />
          {{ $t('search.foundByBarcode') }} · {{ $t('search.package', { size: formatPackageSize(data.coffee.packageSizeG) }) }}
        </p>
        <CoffeeRow :coffee="data.coffee" />
      </template>
      <SearchEmpty
        v-else
        :title="$t('search.barcodeNotFoundTitle')"
        :hint="$t('search.barcodeHint')"
      />
    </template>

    <SearchEmpty
      v-else-if="data?.kind === 'invalidGtin'"
      :title="$t('search.barcodeInvalidTitle', { query: q })"
      :hint="$t('search.barcodeInvalidHint')"
    />
  </div>
</template>
