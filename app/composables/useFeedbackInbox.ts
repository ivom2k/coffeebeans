import type { Ref } from 'vue';
import type { FeedbackItem, FeedbackStatus } from '#shared/types/feedback';

// The admin feedback inbox for one status, fetched in the browser only. Changing `status` loads
// that tab. The page takes a moved message off its tab itself, since it moves focus to the one
// that takes its place.
export const useFeedbackInbox = (status: Readonly<Ref<FeedbackStatus>>) => {
  const { data, status: loadStatus, error } = useFetch('/api/admin/feedback', {
    query: { status },
    server: false,
    default: (): FeedbackItem[] => [],
  });

  // The menu's badge follows on its own: the message is moved whether or not that request works.
  const moveTo = async (id: number, next: FeedbackStatus): Promise<void> => {
    await $fetch(`/api/admin/feedback/${id}`, { method: 'PATCH', body: { status: next } });
    void refreshAdminInboxCounts();
  };

  const remove = (id: number) => {
    data.value = data.value.filter(item => item.id !== id);
  };

  return { items: readonly(data), status: readonly(loadStatus), error: readonly(error), moveTo, remove };
};
