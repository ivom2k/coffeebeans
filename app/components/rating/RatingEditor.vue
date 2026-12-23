<script setup lang="ts">
import type { Ref } from 'vue';
import type { RatingInput } from '#shared/types/rating';

// The signed-in part of the rating page. It loads the user's machines and any earlier
// rating, saves, then returns to the coffee page, whose numbers are already fresh: the save
// emptied the page cache.
const props = defineProps<{ slug: string }>();

const { t } = useI18n();
const toast = useToast();
const localePath = useLocalePath();
const { rating, status, save } = useMyRating(() => props.slug);
const { machines, status: machinesStatus } = useMyMachines();
const saving: Ref<boolean> = shallowRef(false);
// Stays on the form until the next try: a toast would be gone in seconds, so it is only for a user
// who has left.
const failure: Ref<string | null> = shallowRef(null);

const loaded = computed(() => status.value === 'success' && machinesStatus.value === 'success');
// The user can leave the form while the rating is on its way.
const left: Ref<boolean> = shallowRef(false);
onBeforeUnmount(() => {
  left.value = true;
});

const failed = computed(() => status.value === 'error' || machinesStatus.value === 'error');

const submit = async (input: RatingInput) => {
  saving.value = true;
  failure.value = null;
  const saved = await save(input).then(() => true, () => false);
  if (saved) {
    toast.add({ title: t('rating.saved'), color: 'success', icon: 'i-lucide-check' });
    // Saving until the coffee page is there, so a second press sends nothing.
    if (!left.value) {
      await navigateTo(localePath(`/kohv/${props.slug}`));
    }
  } else if (left.value) {
    toast.add({ title: t('rating.saveFailed'), color: 'error', icon: 'i-lucide-circle-alert' });
  } else {
    failure.value = t('rating.saveFailed');
  }
  saving.value = false;
};
</script>

<template>
  <RatingForm
    v-if="loaded"
    :initial="rating"
    :machines="machines"
    :saving="saving"
    :failure="failure"
    @submit="submit"
  />
  <p
    v-else-if="failed"
    role="alert"
    class="text-error"
  >
    {{ $t('rating.loadFailed') }}
  </p>
  <div
    v-else
    class="flex justify-center py-10"
  >
    <UIcon
      name="i-lucide-loader-circle"
      class="size-6 animate-spin text-muted"
    />
  </div>
</template>
