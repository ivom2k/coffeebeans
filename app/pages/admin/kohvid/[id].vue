<script setup lang="ts">
import type { AsyncDataRequestStatus } from '#app';
import type { Ref } from 'vue';
import type { CoffeeConflict, CoffeeEditorInput } from '#shared/types/catalogue';

// One coffee in the editor, by id rather than slug, since the slug is one of the things it edits.
definePageMeta({ layout: 'admin' });

const { t } = useI18n();
const toast = useToast();
const { announce } = useOutcomeAnnouncer();
const route = useRoute();
const localePath = useLocalePath();
const { formatDate } = useFormatters();

const id = Number(route.params.id);
const { coffee, status: coffeeStatus, error: coffeeError, save, uploadImage, removeImage, markReviewed } = useCoffeeEditor(id);
const { brands, status: brandsStatus, error: brandsError } = useCatalogueBrands();

// Both loads behind one state: the first refusal (401, 403) or failure explains the page.
const status = computed((): AsyncDataRequestStatus => {
  if (coffeeStatus.value === 'error' || brandsStatus.value === 'error') {
    return 'error';
  }
  return coffeeStatus.value === 'success' && brandsStatus.value === 'success' ? 'success' : 'pending';
});
const error = computed(() => coffeeError.value ?? brandsError.value);

const brandName = computed(() => brands.value.find(brand => brand.id === coffee.value?.brandId)?.name ?? '');
useSeoMeta({ title: () => coffee.value?.name ?? t('catalogue.listTitle') });

const saving: Ref<boolean> = shallowRef(false);
const conflict: Ref<CoffeeConflict | null> = shallowRef(null);
const { failure, fail, clear: clearFailure, hasLeft } = useFormFailure();
const uploading: Ref<boolean> = shallowRef(false);
const { failure: photoFailure, fail: failPhoto, clear: clearPhotoFailure } = useFormFailure();
const marking: Ref<boolean> = shallowRef(false);

const succeed = (title: string) => toast.add({ title, color: 'success', icon: 'i-lucide-check' });

const submit = async (input: CoffeeEditorInput) => {
  saving.value = true;
  conflict.value = null;
  try {
    await save(input);
    succeed(t('catalogue.saved'));
  } catch (refusal) {
    conflict.value = coffeeConflictOf(refusal);
    if (conflict.value === null || hasLeft()) {
      fail(t('catalogue.saveFailed'));
    }
  } finally {
    saving.value = false;
  }
};

// 413 comes from the handler's size check or from Caddy's cap; 422 names what sharp refused.
const uploadFailure = (refusal: unknown) => {
  if (statusCodeOf(refusal) === 413 || failureReasonOf(refusal) === 'tooLarge') {
    return t('catalogue.photoTooLarge');
  }
  return failureReasonOf(refusal) === 'unsupported' ? t('catalogue.photoUnsupported') : t('catalogue.photoFailed');
};

const upload = async (file: File) => {
  uploading.value = true;
  clearPhotoFailure();
  try {
    await uploadImage(file);
    succeed(t('catalogue.photoSaved'));
  } catch (refusal) {
    failPhoto(uploadFailure(refusal));
  } finally {
    uploading.value = false;
  }
};

const remove = async () => {
  uploading.value = true;
  clearPhotoFailure();
  try {
    await removeImage();
    succeed(t('catalogue.photoRemoved'));
  } catch {
    failPhoto(t('catalogue.photoFailed'));
  } finally {
    uploading.value = false;
  }
};

const reviewedText = computed(() => (coffee.value?.reviewedAt
  ? t('catalogue.reviewedAt', { date: formatDate(coffee.value.reviewedAt) })
  : t('catalogue.neverReviewed')));
const review = async () => {
  if (marking.value) {
    return;
  }
  marking.value = true;
  try {
    await markReviewed();
    void announce(reviewedText.value);
  } catch {
    toast.add({ title: t('catalogue.markReviewedFailed'), color: 'error', icon: 'i-lucide-circle-alert' });
  } finally {
    marking.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col gap-5">
    <AdminLoad
      :status="status"
      :error="error"
      :not-found-text="$t('catalogue.notFound')"
    >
      <template v-if="coffee">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="flex flex-col gap-1">
            <span class="text-sm text-muted">
              <NuxtLinkLocale
                to="/admin/kohvid"
                class="hover:text-default"
              >{{ $t('catalogue.listTitle') }}</NuxtLinkLocale> / {{ brandName }}
            </span>
            <h1 class="text-[28px] leading-tight font-bold text-highlighted">
              {{ coffee.name }}
            </h1>
          </div>
          <!-- A draft has no public page yet. -->
          <UButton
            v-if="coffee.status !== 'DRAFT'"
            :to="localePath(`/kohv/${coffee.slug}`)"
            :label="$t('catalogue.viewPage')"
            trailing-icon="i-lucide-external-link"
            color="neutral"
            variant="ghost"
          />
        </div>

        <CatalogueCoffeeForm
          :initial="coffee"
          :saved-status="coffee.status"
          :brands="brands"
          :saving="saving"
          :conflict="conflict"
          @attempt="clearFailure"
          @submit="submit"
          @cancel="navigateTo(localePath('/admin/kohvid'))"
        >
          <template #photo>
            <CatalogueImage
              :image-url="coffee.imageUrl"
              :busy="uploading"
              :failure="photoFailure"
              @upload="upload"
              @remove="remove"
            />
          </template>
          <template #review>
            {{ reviewedText }}
            ·
            <UButton
              :label="$t('catalogue.markReviewed')"
              :aria-disabled="marking || undefined"
              variant="link"
              class="min-h-11 px-0 text-sm font-semibold"
              @click="review"
            />
          </template>
          <template #failure>
            <p
              v-if="failure"
              role="alert"
              class="text-sm text-error sm:text-end"
            >
              {{ failure }}
            </p>
          </template>
        </CatalogueCoffeeForm>
      </template>
    </AdminLoad>
  </div>
</template>
