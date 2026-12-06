<script setup lang="ts">
import type { Ref } from 'vue';
import type { QueuedSuggestion } from '#shared/types/suggestion';

// The admin suggestion queue from the UI canvas (Admin-ettepanekud): what waits, oldest first, and
// the chosen one beside it. The choice is in the address (?id=), so it survives a reload and the
// trip to the pre-filled coffee form and back. Everything shown is other users' text, as text.
definePageMeta({ layout: 'admin' });

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { formatDate } = useFormatters();
useSeoMeta({ title: () => t('suggestionQueue.title') });

const { suggestions, status, error, remove } = useSuggestionQueue();

const requestedId = computed(() => {
  const value = Number(route.query.id);
  return Number.isInteger(value) && value > 0 ? value : null;
});
// The requested one while it waits, otherwise the oldest.
const selectedId = computed(() => (suggestions.value.some(item => item.id === requestedId.value)
  ? requestedId.value
  : suggestions.value[0]?.id ?? null));

// Focus follows a choice the admin made, never the page's first load.
const focusDetail: Ref<boolean> = shallowRef(false);
const pageHeading = useTemplateRef('pageHeading');
watch(() => route.query.id, () => {
  focusDetail.value = true;
});

const meta = (item: QueuedSuggestion) => [
  t(`suggestion.type.${item.type}`),
  formatDate(item.createdAt),
  ...(item.hasPhoto ? [t('suggestionQueue.hasPhoto')] : []),
  ...(item.type === 'COFFEE_BEAN' && item.details.url ? [t('suggestionQueue.hasLink')] : []),
].join(' · ');

// After an outcome: on to the one that took its place (or the one before it), then off the list.
// In that order: removed first, the address would still name it for a render, and the oldest
// suggestion would be chosen and fetched in between.
const settle = async (id: number) => {
  const index = suggestions.value.findIndex(item => item.id === id);
  const rest = suggestions.value.filter(item => item.id !== id);
  const next = rest[Math.min(index, rest.length - 1)]?.id;
  await router.replace({ query: next === undefined ? {} : { id: String(next) } });
  remove(id);
  // The last one is gone with its buttons, so focus goes to the heading above the empty queue.
  if (next === undefined) {
    await nextTick();
    pageHeading.value?.focus();
  }
};
</script>

<template>
  <div class="flex flex-col gap-5">
    <h1
      ref="pageHeading"
      tabindex="-1"
      class="text-[28px] leading-tight font-bold text-highlighted focus:outline-none"
    >
      {{ $t('suggestionQueue.title') }}
    </h1>

    <AdminLoad
      :status="status"
      :error="error"
    >
      <p
        v-if="suggestions.length === 0"
        class="text-muted"
      >
        {{ $t('suggestionQueue.empty') }}
      </p>
      <div
        v-else
        class="flex flex-wrap items-start gap-5"
      >
        <ul
          :aria-label="$t('suggestionQueue.listLabel', { count: suggestions.length })"
          class="flex w-full flex-col gap-2 lg:w-72 lg:shrink-0"
        >
          <li
            v-for="item in suggestions"
            :key="item.id"
          >
            <NuxtLinkLocale
              :to="{ path: '/admin/ettepanekud', query: { id: item.id } }"
              replace
              :aria-current="item.id === selectedId ? 'true' : undefined"
              class="flex flex-col gap-1 rounded-xl bg-default p-3.5 text-default ring-inset hover:bg-elevated/60"
              :class="item.id === selectedId ? 'ring-2 ring-primary' : 'ring ring-default'"
            >
              <span class="text-[13px] text-muted">{{ meta(item) }}</span>
              <span class="font-semibold wrap-anywhere">{{ queuedTitle(item) ?? $t('suggestion.photoOnly') }}</span>
            </NuxtLinkLocale>
          </li>
        </ul>

        <SuggestionReview
          v-if="selectedId !== null"
          :id="selectedId"
          :key="selectedId"
          :focus-on-load="focusDetail"
          class="min-w-0 flex-1 basis-96"
          @settled="settle"
        />
      </div>
    </AdminLoad>
  </div>
</template>
