<script setup lang="ts">
import { et } from '@nuxt/ui/locale';
</script>

<template>
  <!-- A screen reader says the label before each toast's text; the default is English. -->
  <UApp
    :locale="et"
    :toaster="{ label: $t('common.toast') }"
  >
    <!-- Screen readers hear nothing when the app changes page in the browser, so the route
         announcer reads out the new page's title. The announcer is the one polite region
         that pages speak through with useAnnouncer(), such as the search page's result count. -->
    <NuxtRouteAnnouncer />
    <NuxtAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
