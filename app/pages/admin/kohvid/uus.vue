<script setup lang="ts">
import type { AsyncDataRequestStatus } from '#app';
import type { Ref } from 'vue';
import type { CoffeeConflict, CoffeeEditorInput } from '#shared/types/catalogue';

// A new coffee starts as a draft. The photo needs the coffee's id, so saving moves on to the
// editor, where it can be added. Opened from the suggestion queue (?ettepanek=<id>), the form
// starts from the suggestion's name with what the user sent beside it, and saving it also resolves
// the suggestion (decisions log §6).
definePageMeta({ layout: 'admin' });

const { t } = useI18n();
const toast = useToast();
const localePath = useLocalePath();
const route = useRoute();
useSeoMeta({ title: () => t('catalogue.newTitle') });

const queryId = Number(route.query.ettepanek);
const suggestionId = Number.isInteger(queryId) && queryId > 0 ? queryId : null;

const brandsLoad = useCatalogueBrands();
const { brands } = brandsLoad;
const review = suggestionId === null ? null : useSuggestionForReview(suggestionId);
const suggestion = computed(() => review?.suggestion.value ?? null);

// One answer for both loads: the form copies `initial` once when it mounts, so it waits for the
// suggestion too.
const loads = computed(() => [brandsLoad, ...(review ? [review] : [])]);
const status = computed((): AsyncDataRequestStatus => {
  const statuses = loads.value.map(load => load.status.value);
  if (statuses.includes('error')) {
    return 'error';
  }
  return statuses.every(value => value === 'success') ? 'success' : 'pending';
});
const error = computed(() => loads.value.map(load => load.error.value).find(value => value) ?? null);

const initial = computed(() => ({
  ...emptyCoffee(),
  name: suggestion.value?.type === 'COFFEE_BEAN' ? suggestion.value.details.name ?? '' : '',
}));

const saving: Ref<boolean> = shallowRef(false);
const conflict: Ref<CoffeeConflict | null> = shallowRef(null);
const { failure, fail, clear: clearFailure, hasLeft } = useFormFailure();
// Another tab reviewed the suggestion while this form was open; nothing was saved.
const reviewedMeanwhile: Ref<boolean> = shallowRef(false);

const save = (input: CoffeeEditorInput) => (suggestionId === null
  ? createCatalogueCoffee(input)
  : approveCoffeeSuggestion(suggestionId, input));

const forgetFailure = () => {
  clearFailure();
  reviewedMeanwhile.value = false;
};
const submit = async (input: CoffeeEditorInput) => {
  saving.value = true;
  conflict.value = null;
  try {
    const { id } = await save(input);
    toast.add({ title: t(suggestionId === null ? 'catalogue.saved' : 'suggestionQueue.done.coffeeAdded'), color: 'success', icon: 'i-lucide-check' });
    // An admin who has gone elsewhere meanwhile stays there.
    if (!hasLeft()) {
      await navigateTo(localePath(`/admin/kohvid/${id}`));
    }
  } catch (refusal) {
    reviewedMeanwhile.value = failureReasonOf(refusal) === 'alreadyReviewed';
    conflict.value = coffeeConflictOf(refusal);
    if (hasLeft() || (!conflict.value && !reviewedMeanwhile.value)) {
      fail(t(reviewedMeanwhile.value ? 'suggestionQueue.reviewedMeanwhile' : 'catalogue.saveFailed'));
    }
  } finally {
    saving.value = false;
  }
};

const back = computed(() => (suggestionId === null
  ? { to: '/admin/kohvid', label: t('catalogue.listTitle') }
  : { to: `/admin/ettepanekud?id=${suggestionId}`, label: t('suggestionQueue.backToQueue') }));
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-col gap-1">
      <NuxtLinkLocale
        :to="back.to"
        class="self-start text-sm text-muted hover:text-default"
      >
        {{ back.label }}
      </NuxtLinkLocale>
      <h1 class="text-[28px] leading-tight font-bold text-highlighted">
        {{ $t('catalogue.newTitle') }}
      </h1>
    </div>

    <AdminLoad
      :status="status"
      :error="error"
      :not-found-text="$t('suggestionQueue.notFound')"
    >
      <p
        v-if="suggestion && suggestion.type !== 'COFFEE_BEAN'"
        role="alert"
        class="text-error"
      >
        {{ $t('suggestionQueue.notACoffee') }}
      </p>
      <div
        v-else
        class="flex flex-col gap-5"
        :class="{ 'xl:grid xl:grid-cols-[17rem_minmax(0,1fr)] xl:items-start': suggestion }"
      >
        <!-- First in the reading order, and to the left of the form from xl up, where it stays in
             view while the barcode is typed into a package. Without it there is no grid: the form
             would take its narrow column. -->
        <aside
          v-if="suggestion"
          aria-labelledby="suggestion-aside-title"
          class="flex flex-col gap-4 rounded-lg bg-default p-5 ring ring-default ring-inset xl:sticky xl:top-4"
        >
          <h2
            id="suggestion-aside-title"
            class="text-[17px] font-bold text-highlighted"
          >
            {{ $t('suggestionQueue.fromSuggestion') }}
          </h2>
          <SuggestionReviewDetails :suggestion="suggestion" />
          <p
            v-if="suggestion.hasPhoto"
            class="flex gap-2 text-sm/relaxed"
          >
            <UIcon
              name="i-lucide-scan-barcode"
              class="mt-0.5 size-5 shrink-0 text-muted"
            />
            {{ $t('suggestionQueue.barcodeHint') }}
          </p>
        </aside>

        <CatalogueCoffeeForm
          class="min-w-0"
          :initial="initial"
          :saved-status="null"
          :brands="brands"
          :saving="saving"
          :conflict="conflict"
          @attempt="forgetFailure"
          @submit="submit"
          @cancel="navigateTo(localePath(back.to))"
        >
          <template #photo>
            <section class="flex flex-col gap-2 rounded-lg bg-default p-5 ring ring-default ring-inset lg:p-6">
              <h2 class="text-[17px] font-bold text-highlighted">
                {{ $t('catalogue.photo') }}
              </h2>
              <p class="text-sm text-muted">
                {{ $t('catalogue.photoSaveFirst') }}
              </p>
            </section>
          </template>
          <template #failure>
            <div
              v-if="reviewedMeanwhile"
              role="alert"
              class="flex flex-col gap-1 rounded-lg bg-warning/10 p-4 forced-colors:border"
            >
              <strong class="text-highlighted">{{ $t('suggestionQueue.reviewedMeanwhile') }}</strong>
              <NuxtLinkLocale
                to="/admin/ettepanekud"
                class="self-start font-semibold text-primary underline underline-offset-2"
              >
                {{ $t('suggestionQueue.backToQueue') }}
              </NuxtLinkLocale>
            </div>
            <p
              v-else-if="failure"
              role="alert"
              class="text-sm text-error sm:text-end"
            >
              {{ failure }}
            </p>
          </template>
        </CatalogueCoffeeForm>
      </div>
    </AdminLoad>
  </div>
</template>
