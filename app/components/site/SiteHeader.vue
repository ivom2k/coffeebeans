<template>
  <header class="border-b border-default bg-default">
    <UContainer class="flex h-15 items-center justify-between lg:h-17">
      <NuxtLinkLocale
        to="/"
        :aria-label="$t('site.homeLink')"
        class="flex items-center gap-2 text-highlighted lg:gap-2.5"
      >
        <SiteLogo class="size-7 lg:size-8" />
        <span class="text-xl font-bold tracking-[-0.02em] min-[360px]:text-[22px] lg:text-2xl">{{ $t('site.name') }}</span>
      </NuxtLinkLocale>
      <!-- The header is part of every cached page, so the per-user part renders only in the
           browser. It comes before the language menu, so it appears in empty space and moves
           nothing. The menu is in the HTML at once, while its popover code (about 15 KB) stays
           out of the first load and runs once the browser is idle. The gap leaves room for a
           focus ring, which reaches 5 px out from its button. -->
      <div class="flex items-center gap-1.5 min-[360px]:gap-3">
        <ClientOnly>
          <AuthAccountButton />
        </ClientOnly>
        <LazySiteLanguageMenu hydrate-on-idle />
      </div>
    </UContainer>
  </header>
</template>
