import type { Ref } from 'vue';

// Why a page's last save failed: shown on its form, or in a toast once the admin has left the page
// while the save was on its way, since the form can no longer say it (decisions log §7).
export const useFormFailure = () => {
  const toast = useToast();
  const failure: Ref<string | null> = shallowRef(null);
  let left = false;
  onBeforeUnmount(() => {
    left = true;
  });

  const fail = (message: string) => {
    if (left) {
      toast.add({ title: message, color: 'error', icon: 'i-lucide-circle-alert' });
    } else {
      failure.value = message;
    }
  };
  const clear = () => {
    failure.value = null;
  };

  return { failure: readonly(failure), fail, clear, hasLeft: () => left };
};
