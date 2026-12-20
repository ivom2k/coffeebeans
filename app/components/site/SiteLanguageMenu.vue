<script setup lang="ts">
import type { Ref } from 'vue';
import { plannedLanguages } from '#shared/utils/languages';

// A popover with a list, not a dropdown menu: arrow keys skip a menu's disabled items, so keyboard
// and screen-reader users would never meet the planned languages. Switching is a plain link to the
// same page's other URL, so it needs no cookie and the cached header stays the same for everyone.
const { locale, locales } = useI18n();
const localePath = useLocalePath();
const switchLocalePath = useSwitchLocalePath();
const route = useRoute();

const currentName = computed(() => locales.value.find(({ code }) => code === locale.value)?.name);

// An unknown URL has no route, so there is no same page to switch to: the home page instead.
const pathIn = (code: typeof locale.value): string => switchLocalePath(code) || localePath('/', code);

// The header stays in place between pages, so without this the list would still cover the page
// that Back leads to.
const open: Ref<boolean> = shallowRef(false);
watch(() => route.fullPath, () => {
  open.value = false;
});
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'end' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      size="xl"
      :aria-label="$t('site.language', { code: locale.toUpperCase(), name: currentName })"
      class="h-11 min-w-11 justify-center gap-1.5 px-2 text-[15px] aria-expanded:bg-elevated"
    >
      <!-- Narrow phones have no room for both icons beside the logo and the sign-in button. -->
      <UIcon
        name="i-lucide-globe"
        class="size-5 max-[360px]:hidden"
      />
      <span class="uppercase">{{ locale }}</span>
      <UIcon
        name="i-lucide-chevron-down"
        class="size-4 text-muted max-[390px]:hidden"
      />
    </UButton>

    <template #content>
      <!-- Safari stops announcing a list once its bullets are styled away, unless it has the role. -->
      <ul
        role="list"
        class="min-w-52 p-1.5 text-[15px]"
      >
        <li
          v-for="language in locales"
          :key="language.code"
        >
          <!-- NuxtLink marks the current page's own link with aria-current. -->
          <NuxtLink
            :to="pathIn(language.code)"
            :lang="language.language"
            :hreflang="language.language"
            class="flex min-h-11 items-center justify-between gap-4 rounded-md px-3 font-semibold text-default hover:bg-elevated"
            @click="open = false"
          >
            {{ language.name }}
            <UIcon
              v-if="language.code === locale"
              name="i-lucide-check"
              class="size-5 text-primary"
            />
          </NuxtLink>
        </li>
        <li
          v-for="{ code, name, soon } in plannedLanguages"
          :key="code"
          :lang="code"
          class="flex min-h-11 items-center justify-between gap-4 px-3 text-muted"
        >
          {{ name }}
          <span class="text-[13px]">{{ soon }}</span>
        </li>
      </ul>
    </template>
  </UPopover>
</template>
