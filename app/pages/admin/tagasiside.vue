<script setup lang="ts">
import type { Ref } from 'vue';
import { feedbackStatuses, type FeedbackItem, type FeedbackStatus } from '#shared/types/feedback';

// The feedback inbox from the UI canvas: one tab per status, newest first. Messages are a
// visitor's text, so they render as text only, never as markup.
definePageMeta({ layout: 'admin' });

const { t } = useI18n();
const toast = useToast();
const { announce } = useOutcomeAnnouncer();
const { formatDateTime } = useFormatters();
useSeoMeta({ title: () => t('feedbackInbox.title') });

const current: Ref<FeedbackStatus> = shallowRef('NEW');
const { items, status, error, moveTo, remove } = useFeedbackInbox(current);
const { counts, addToNew } = useAdminInboxCounts();

const tabs = computed(() => feedbackStatuses.map(value => ({
  value,
  label: value === 'NEW' && counts.value.newFeedback > 0
    ? t('feedbackInbox.newWithCount', { count: counts.value.newFeedback })
    : t(`feedbackInbox.status.${value}`),
})));

// The server stored only paths on this site; checked again here, since this one becomes an href.
const linkOf = (item: FeedbackItem): string | null =>
  item.pagePath !== null && toPagePath(item.pagePath) === item.pagePath ? item.pagePath : null;

const moves = (item: FeedbackItem) => feedbackStatuses.filter(value => value !== item.status);

const id = useId();
const root = useTemplateRef('root');

// A moved message takes its buttons and focus with it. Focus goes to the message that took its
// place, or the one before it: to the message, not its button, where a second press would move
// that one too. With none left it goes to the open tab. Focus the admin has put elsewhere
// meanwhile stays there. After a mouse press the page doesn't scroll to it: that would put another
// message's button under the pointer, or pull back an admin who has scrolled on.
const focusNext = async (index: number, byPointer: boolean) => {
  await nextTick();
  if (document.activeElement !== document.body) {
    return;
  }
  const next = items.value[Math.min(index, items.value.length - 1)];
  const target = next ? `[data-message="${next.id}"]` : '[role="tab"][aria-selected="true"]';
  root.value?.querySelector<HTMLElement>(target)?.focus({ preventScroll: byPointer });
};

const move = async (item: FeedbackItem, next: FeedbackStatus, press: MouseEvent) => {
  const tab = current.value;
  try {
    await moveTo(item.id, next);
  } catch {
    toast.add({ title: t('feedbackInbox.updateFailed'), color: 'error', icon: 'i-lucide-circle-alert' });
    return;
  }
  const moved = t(`feedbackInbox.moved.${next}`);
  // The admin has gone to another tab meanwhile: that list, and focus on it, are not this move's.
  if (current.value !== tab) {
    void announce(moved);
    return;
  }
  const index = items.value.findIndex(row => row.id === item.id && row.status === item.status);
  // Pressed twice: the first answer has done it all.
  if (index === -1) {
    return;
  }
  remove(item.id);
  // At once, not only with the badge's own request: focus may be on its way to the tab that
  // carries the count.
  addToNew((next === 'NEW' ? 1 : 0) - (item.status === 'NEW' ? 1 : 0));
  void announce(items.value.length === 0 ? `${moved} ${t('feedbackInbox.empty')}` : moved);
  // The keyboard's click has no click count.
  await focusNext(index, press.detail > 0);
};
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-5"
  >
    <h1 class="text-[28px] leading-tight font-bold text-highlighted">
      {{ $t('feedbackInbox.title') }}
    </h1>

    <UTabs
      v-model="current"
      :items="tabs"
      :content="false"
      variant="link"
      :aria-label="$t('feedbackInbox.statusTabs')"
      :ui="{ trigger: 'h-11 px-4 text-[15px]' }"
    />

    <AdminLoad
      :status="status"
      :error="error"
    >
      <p
        v-if="items.length === 0"
        class="text-muted"
      >
        {{ $t('feedbackInbox.empty') }}
      </p>
      <ul
        v-else
        class="flex flex-col gap-3"
      >
        <li
          v-for="item in items"
          :key="item.id"
        >
          <article
            :data-message="item.id"
            tabindex="-1"
            :aria-labelledby="`${id}-${item.id}`"
            class="flex flex-col gap-3 rounded-2xl bg-default p-5 ring ring-default outline-offset-2 outline-primary ring-inset focus-visible:outline-2"
          >
            <div class="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
              <time
                :id="`${id}-${item.id}`"
                :datetime="item.createdAt"
              >{{ formatDateTime(item.createdAt) }}</time>
              <ULink
                v-if="linkOf(item)"
                :to="linkOf(item) ?? undefined"
                class="font-mono text-[13px] text-primary wrap-anywhere"
              >
                {{ item.pagePath }}
              </ULink>
              <span v-else>{{ $t('feedbackInbox.noPage') }}</span>
              <span>{{ item.signedIn ? $t('feedbackInbox.signedIn') : $t('feedbackInbox.anonymous') }}</span>
            </div>
            <p class="text-base/relaxed whitespace-pre-wrap text-highlighted wrap-anywhere">
              {{ item.message }}
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="next in moves(item)"
                :key="next"
                :label="$t(`feedbackInbox.markAs.${next}`)"
                :color="next === 'DONE' ? 'success' : 'neutral'"
                :variant="next === 'DONE' ? 'soft' : 'outline'"
                size="lg"
                class="h-11"
                @click="event => move(item, next, event)"
              />
            </div>
          </article>
        </li>
      </ul>
    </AdminLoad>
  </div>
</template>
