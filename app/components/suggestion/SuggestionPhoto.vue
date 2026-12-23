<script setup lang="ts">
import type { Ref } from 'vue';

// The price-tag photo. Two ways in on a phone: the camera straight away, or any picture already
// taken. A desktop browser ignores `capture` and would open the same file picker twice, so the
// camera button shows only where the main pointer is a finger (pointer-coarse). HEIC is left out
// of `accept` (decisions log §6); the photo is made ready here before it is shown and sent.
const photo = defineModel<File | null>({ required: true });
// A chosen photo takes a moment to resize; the form waits for it instead of sending without it.
const preparing = defineModel<boolean>('preparing', { required: true });

const chosen: Ref<File | null> = shallowRef(null);
const tooLarge: Ref<boolean> = shallowRef(false);
const root = useTemplateRef('root');
const accept = 'image/jpeg,image/png,image/webp';

watch(chosen, async (file) => {
  if (!file) {
    return;
  }
  chosen.value = null;
  preparing.value = true;
  tooLarge.value = false;
  const prepared = await preparePhoto(file);
  preparing.value = false;
  if (prepared.kind === 'tooLarge') {
    tooLarge.value = true;
    return;
  }
  photo.value = prepared.file;
});

// The preview takes the place of the buttons and gives it back, and whichever button had focus goes
// with the swap. Focus moves on to the last button there now ("Eemalda foto" or "Vali pilt", both
// always visible), unless the user is already in another field.
watch([photo, preparing], async () => {
  await nextTick();
  if (!preparing.value && document.activeElement === document.body) {
    root.value?.querySelector<HTMLElement>('div:last-of-type > button')?.focus();
  }
});

// The preview is the prepared copy, so the user sees what is sent. Its URL is released whenever
// the photo changes and when the form goes away.
const previewUrl = computed(() => (photo.value ? URL.createObjectURL(photo.value) : null));
watch(previewUrl, (_url, previous) => {
  if (previous) {
    URL.revokeObjectURL(previous);
  }
});
onBeforeUnmount(() => {
  // Switched to the machine form mid-resize: nothing is left to wait for.
  preparing.value = false;
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
  }
});
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-2"
  >
    <span
      id="suggestion-photo-label"
      class="font-semibold text-highlighted"
    >{{ $t('suggestion.photo') }}</span>

    <div
      v-if="photo && previewUrl"
      class="flex items-center gap-4 rounded-lg bg-default p-3 ring ring-default ring-inset"
    >
      <img
        :src="previewUrl"
        :alt="$t('suggestion.photoPreview')"
        class="size-24 rounded-md bg-elevated object-cover"
      >
      <UButton
        :label="$t('suggestion.photoRemove')"
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        size="xl"
        class="h-11"
        @click="photo = null"
      />
    </div>

    <div
      v-else
      role="group"
      aria-labelledby="suggestion-photo-label"
      aria-describedby="suggestion-photo-hint"
      class="flex flex-col gap-2"
    >
      <UFileUpload
        v-slot="{ open }"
        v-model="chosen"
        :accept="accept"
        capture="environment"
        :dropzone="false"
        :interactive="false"
        reset
        class="hidden pointer-coarse:flex"
      >
        <UButton
          :label="$t('suggestion.photoCamera')"
          icon="i-lucide-camera"
          size="xl"
          block
          :loading="preparing"
          class="h-13 text-base"
          @click="open()"
        />
      </UFileUpload>
      <UFileUpload
        v-slot="{ open }"
        v-model="chosen"
        :accept="accept"
        :dropzone="false"
        :interactive="false"
        reset
      >
        <UButton
          :label="$t('suggestion.photoChoose')"
          icon="i-lucide-image"
          color="neutral"
          variant="outline"
          size="xl"
          block
          :loading="preparing"
          class="h-13 text-base"
          @click="open()"
        />
      </UFileUpload>
    </div>

    <p
      id="suggestion-photo-hint"
      class="text-sm/normal text-muted"
    >
      {{ $t('suggestion.photoPrivacy') }}
    </p>
    <p
      v-if="tooLarge"
      role="alert"
      class="text-sm text-error"
    >
      {{ $t('suggestion.photoTooLarge') }}
    </p>
  </div>
</template>
