<script setup lang="ts">
import type { Ref } from 'vue';

// The coffee's photo, saved as soon as it is chosen. The server re-encodes it (decisions log §4),
// so what shows here afterwards is what visitors get. HEIC isn't offered, so iPhones send JPEG:
// sharp's prebuilt binaries can't decode HEIC (§6).
const props = defineProps<{ imageUrl: string | null; busy: boolean; failure: string | null }>();
const emit = defineEmits<{ upload: [file: File]; remove: [] }>();

const root = useTemplateRef('root');
const chosen: Ref<File | null> = shallowRef(null);
watch(chosen, (file) => {
  if (file) {
    emit('upload', file);
    chosen.value = null;
  }
});

// While a photo is on its way the buttons say they are unavailable rather than being disabled,
// which would drop focus, as in SiteSubmitButton.
const unlessBusy = (run: () => void) => {
  if (!props.busy) {
    run();
  }
};

// "Eemalda foto" goes with the photo it removed; focus goes on to "Vali foto".
watch(() => props.imageUrl, async (url) => {
  await nextTick();
  if (url === null && document.activeElement === document.body) {
    root.value?.querySelector<HTMLElement>('button')?.focus();
  }
});
</script>

<template>
  <section
    ref="root"
    class="flex flex-wrap items-center gap-5 rounded-lg bg-default p-5 ring ring-default ring-inset lg:p-6"
  >
    <img
      v-if="imageUrl"
      :src="imageUrl"
      :alt="$t('catalogue.photoCurrent')"
      class="h-30 w-40 rounded-md bg-primary-50 object-contain"
    >
    <CoffeeBeanArt
      v-else
      size="lg"
      class="h-30 w-40 rounded-md"
    />
    <div class="flex min-w-0 flex-1 basis-70 flex-col items-start gap-2">
      <h2 class="text-[17px] font-bold text-highlighted">
        {{ $t('catalogue.photo') }}
      </h2>
      <p class="text-sm/normal text-muted">
        {{ $t('catalogue.photoLead') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UFileUpload
          v-slot="{ open }"
          v-model="chosen"
          accept="image/jpeg,image/png,image/webp"
          :dropzone="false"
          :interactive="false"
          reset
        >
          <UButton
            :label="$t('catalogue.photoChoose')"
            :icon="busy ? 'i-lucide-loader-circle' : 'i-lucide-image-up'"
            :aria-disabled="busy || undefined"
            color="neutral"
            variant="outline"
            size="lg"
            class="min-h-11"
            :ui="{ leadingIcon: busy ? 'animate-spin' : '' }"
            @click="unlessBusy(open)"
          />
        </UFileUpload>
        <UButton
          v-if="imageUrl"
          :label="$t('catalogue.photoRemove')"
          :aria-disabled="busy || undefined"
          color="error"
          variant="ghost"
          size="lg"
          class="min-h-11"
          @click="unlessBusy(() => emit('remove'))"
        />
      </div>
      <p
        v-if="failure"
        role="alert"
        class="text-sm text-error"
      >
        {{ failure }}
      </p>
    </div>
  </section>
</template>
