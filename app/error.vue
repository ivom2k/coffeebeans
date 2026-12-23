<script setup lang="ts">
import type { NuxtError } from '#app';
import { et } from '@nuxt/ui/locale';

const props = defineProps<{ error: NuxtError }>();

const { t } = useI18n();
const localePath = useLocalePath();

const notFound = computed(() => props.error.statusCode === 404);

useSeoMeta({ title: () => (notFound.value ? t('error.notFoundTitle') : t('error.title')) });
</script>

<!-- Nuxt renders this instead of app.vue, so it brings its own UApp and layout. No useRobotsRule()
     here: on the server Nuxt renders the page through an internal address the robots module skips,
     so the call throws and takes the content with it. Search engines don't index a 404 or 500. -->
<template>
  <UApp :locale="et">
    <NuxtLayout>
      <div class="flex max-w-xl flex-col gap-3">
        <h1 class="text-[26px] leading-tight font-bold tracking-[-0.01em] text-highlighted">
          {{ notFound ? $t('error.notFoundTitle') : $t('error.title') }}
        </h1>
        <p class="leading-normal text-muted">
          {{ notFound ? $t('error.notFoundText') : $t('error.text') }}
        </p>
        <!-- A link, so it works before JavaScript runs; the router clears the error on navigation.
             replace: Back then skips the address that failed. -->
        <UButton
          :to="localePath('/')"
          replace
          size="xl"
          class="self-start"
          :label="$t('error.home')"
        />
      </div>
    </NuxtLayout>
  </UApp>
</template>
