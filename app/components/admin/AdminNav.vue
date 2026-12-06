<script setup lang="ts">
import type { InboxCounts } from '#shared/types/feedback';

// Only what exists, so the menu never links to a page that isn't there. A count shows as a badge
// when something waits, named for screen readers by what it counts.
const items: readonly { to: string; label: string; count?: keyof InboxCounts; countLabel?: string }[] = [
  { to: '/admin/kohvid', label: 'admin.coffees' },
  { to: '/admin/ettepanekud', label: 'admin.suggestions', count: 'pendingSuggestions', countLabel: 'admin.pendingCount' },
  { to: '/admin/tagasiside', label: 'admin.feedback', count: 'newFeedback', countLabel: 'admin.newCount' },
];

const { counts } = useAdminInboxCounts();
const countOf = (item: (typeof items)[number]) => (item.count ? counts.value[item.count] : 0);
</script>

<template>
  <nav
    :aria-label="$t('admin.nav')"
    class="flex gap-1 overflow-x-auto px-3 pt-3 lg:w-60 lg:shrink-0 lg:flex-col lg:px-3 lg:pt-6"
  >
    <NuxtLinkLocale
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-md px-3.5 text-default hover:bg-elevated/60"
      active-class="bg-primary-50 font-semibold"
    >
      {{ $t(item.label) }}
      <UBadge
        v-if="countOf(item) > 0"
        :label="String(countOf(item))"
        :aria-label="$t(item.countLabel ?? 'admin.newCount', countOf(item))"
        size="sm"
        class="rounded-full"
      />
    </NuxtLinkLocale>
  </nav>
</template>
