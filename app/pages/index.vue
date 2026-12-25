<script setup lang="ts">
import type { RankingFilters } from '#shared/types/coffee';

const { t } = useI18n();
const route = useRoute();

useSeoMeta({ description: () => t('home.lead') });

// Only the known parameters go to the API, which validates them; an invalid value
// typed into the URL ends on the error page. The time limit is for a shop with a weak signal: a
// request nothing answers would otherwise neither bring the list nor fail for minutes.
const query = computed(() => ({ roast: route.query.roast, issues: route.query.issues }));
const { data, error, status, refresh } = await useFetch('/api/ranking', { query, timeout: 10_000 });
if (error.value) {
  throw createError({ statusCode: error.value.statusCode, statusMessage: error.value.statusMessage, fatal: true });
}

const roastLevelsIn = (value: unknown): number[] => typeof value === 'string'
  ? value.split(',').map(Number).filter(level => Number.isInteger(level) && level >= 1 && level <= 5)
  : [];

// The URL holds the filters, so a filtered list can be shared and survives a reload.
const filtersInUrl = computed<RankingFilters>(() => ({
  roastLevels: roastLevelsIn(route.query.roast),
  fewIssuesOnly: route.query.issues === 'few',
}));

// Until the URL has caught up with a tap, the controls show the newest request instead, so
// the tap shows at once and a second quick tap builds on it. Built on the old URL, the second
// tap's navigation would cancel the first one's and lose that tap.
const requested = shallowRef<RankingFilters | null>(null);

// router.replace, not navigateTo: while an earlier tap's navigation is still running route
// middleware, navigateTo takes itself for a middleware's return value and doesn't navigate.
const router = useRouter();

const filters = computed<RankingFilters>({
  get: () => requested.value ?? filtersInUrl.value,
  set: async (next) => {
    requested.value = next;
    try {
      await router.replace({
        query: {
          roast: next.roastLevels.length > 0 ? next.roastLevels.join(',') : undefined,
          issues: next.fewIssuesOnly ? 'few' : undefined,
        },
      });
    } finally {
      // A newer tap's request stays until its own navigation ends.
      if (requested.value === next) {
        requested.value = null;
      }
    }
  },
});

const filtered = computed(() => filters.value.roastLevels.length > 0 || filters.value.fewIssuesOnly);
const rankingHeading = useTemplateRef('rankingHeading');

// A chip only says "pressed"; the list it changes is out of sight for a screen reader, so the
// new counts are announced once the list has arrived, or that it hasn't. Not on loading the page,
// which doesn't change the data after this point.
const { announce } = useOutcomeAnnouncer();
const listOutcome = computed(() => {
  const ranked = data.value?.ranked.length ?? 0;
  const unrated = data.value?.unrated.length ?? 0;
  const rankedPart = ranked > 0
    ? t('ranking.rankedCount', ranked)
    : t(filtered.value ? 'ranking.emptyFiltered' : 'ranking.empty');
  return unrated > 0 ? `${rankedPart} ${t('ranking.unratedCount', { count: unrated })}` : rankedPart;
});
// A failed request leaves no data, which is not the same as no coffees.
//
// What stands in the list's place goes when that changes: a coffee's link, the retry button. If
// focus was on it, it moves to the list's heading instead of falling back to the top of the page.
watch(data, async (list) => {
  const focused = document.activeElement;
  if (list) {
    void announce(listOutcome.value);
  }
  await nextTick();
  if (focused && !focused.isConnected) {
    rankingHeading.value?.focus();
  }
});
watch(error, (failure) => {
  if (failure) {
    void announce(t('ranking.loadFailed'));
  }
});

// Focus moves to the list's heading at once: the button may stay a moment, until the list comes.
const clearFilters = () => {
  filters.value = { roastLevels: [], fewIssuesOnly: false };
  rankingHeading.value?.focus();
};

// Asks again after a failed request, one request at a time.
const retrying = computed(() => status.value === 'pending');
const retry = () => {
  if (!retrying.value) {
    void refresh();
  }
};
</script>

<template>
  <div class="flex flex-col gap-4 lg:gap-6">
    <div class="flex max-w-2xl flex-col gap-1.5 lg:gap-4">
      <h1 class="text-[26px] leading-tight font-bold tracking-[-0.01em] text-highlighted lg:text-[2.5rem]">
        {{ $t('home.title') }}
      </h1>
      <p class="text-base/normal text-muted lg:text-lg/normal">
        {{ $t('home.lead') }}
      </p>
    </div>

    <SearchField class="max-w-2xl" />

    <section
      aria-labelledby="ranking-heading"
      class="flex flex-col gap-2"
    >
      <h2
        id="ranking-heading"
        ref="rankingHeading"
        tabindex="-1"
        class="mt-1 text-xl font-bold text-highlighted outline-none"
      >
        {{ $t('ranking.title') }}
      </h2>
      <!-- Under the heading, not under the search field: they filter this list, and the
           search doesn't take them. -->
      <CoffeeRankingFilters
        v-model="filters"
        class="mb-2"
      />
      <ol
        v-if="data && data.ranked.length > 0"
        class="flex flex-col gap-2"
      >
        <li
          v-for="(coffee, index) in data.ranked"
          :key="coffee.slug"
        >
          <CoffeeRow
            :coffee="coffee"
            :rank="index + 1"
          />
        </li>
      </ol>
      <div
        v-else-if="!data"
        class="flex flex-col items-start gap-3"
      >
        <!-- No data: the last request failed (one that fails on loading the page ends on the error
             page instead). It stays until a list arrives, also while the next one is on its way.
             No alert role: the watcher above says it, again after each failure. -->
        <p class="text-error">
          {{ $t('ranking.loadFailed') }}
        </p>
        <!-- Not really disabled while it waits, which would drop focus (SiteSubmitButton). -->
        <UButton
          color="neutral"
          variant="outline"
          size="xl"
          class="min-h-11"
          :label="$t('ranking.retry')"
          :leading-icon="retrying ? 'i-lucide-loader-circle' : undefined"
          :aria-disabled="retrying || undefined"
          :ui="{ leadingIcon: 'animate-spin' }"
          @click="retry"
        />
      </div>
      <div
        v-else
        class="flex flex-col items-start gap-3"
      >
        <p class="text-muted">
          {{ filtered ? $t('ranking.emptyFiltered') : $t('ranking.empty') }}
        </p>
        <!-- min-h-11: Nuxt UI's xl button is 40 px; 44 like every other thumb target. -->
        <UButton
          v-if="filtered"
          color="neutral"
          variant="outline"
          size="xl"
          class="min-h-11"
          :label="$t('ranking.clearFilters')"
          @click="clearFilters"
        />
      </div>
    </section>

    <section
      v-if="data && data.unrated.length > 0"
      aria-labelledby="unrated-heading"
      class="flex flex-col gap-2"
    >
      <h2
        id="unrated-heading"
        class="mt-3 text-xl font-bold text-highlighted"
      >
        {{ $t('ranking.unratedTitle') }}
      </h2>
      <ul class="flex flex-col gap-2">
        <li
          v-for="coffee in data.unrated"
          :key="coffee.slug"
        >
          <CoffeeRow :coffee="coffee" />
        </li>
      </ul>
    </section>

    <!-- The same for every visitor, so it may sit on the cached page. -->
    <NuxtLinkLocale
      to="/soovita"
      class="mt-2 flex max-w-2xl items-center justify-between gap-3 rounded-lg bg-primary-50 p-4 text-default"
    >
      <span class="flex flex-col gap-0.5">
        <span class="font-semibold">{{ $t('suggestion.homeCardTitle') }}</span>
        <span class="text-sm text-primary-800">{{ $t('suggestion.homeCardText') }}</span>
      </span>
      <UIcon
        name="i-lucide-chevron-right"
        class="size-5.5 shrink-0 text-primary-800"
      />
    </NuxtLinkLocale>
  </div>
</template>
