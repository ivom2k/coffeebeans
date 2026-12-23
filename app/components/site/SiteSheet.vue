<script setup lang="ts">
// The bottom sheet from the UI canvas: feedback, sign-in and "Minu masinad" all open in one, so
// what a sheet needs to work without a mouse is settled here once.
const open = defineModel<boolean>('open', { required: true });
withDefaults(defineProps<{
  title: string;
  description?: string;
  // Off where the sheet has a button of its own that closes it.
  closeButton?: boolean;
}>(), { description: undefined, closeButton: true });
useCloseOnNavigation(open);

// Still on screen, sliding away included.
let present = false;
let waiting: readonly (() => void)[] = [];
watch(open, (isOpen) => {
  present ||= isOpen;
}, { immediate: true });

// Runs something once the sheet is gone and focus is back on the page, or at once if it already
// is. An announcement made earlier is cut off by focus moving.
const whenClosed = (run: () => void) => {
  if (present) {
    waiting = [...waiting, run];
  } else {
    run();
  }
};
defineExpose({ whenClosed });

// The drawer library leaves focus on the button behind the sheet, so a screen reader never hears
// that it opened. The sheet itself takes it, rather than its first field: the title is read out,
// and a phone's keyboard stays down until the user picks a field.
const focusSheet = (event: Event) => {
  if (event.target instanceof HTMLElement) {
    event.target.focus({ preventScroll: true });
  }
};
// The library sends this event, and puts focus back, a moment before the sheet leaves the page, so
// what waits runs once it has really left: until then focus can still be inside it.
const onClosed = ({ target }: Event) => {
  const settle = () => {
    if (open.value) {
      return;
    }
    if (target instanceof Node && target.isConnected) {
      setTimeout(settle, 20);
      return;
    }
    present = false;
    const runs = waiting;
    waiting = [];
    runs.forEach(run => run());
  };
  setTimeout(settle, 20);
};
</script>

<template>
  <!-- A phone's screen reader has no Escape key and can't drag the sheet down: hence the button. -->
  <UDrawer
    v-model:open="open"
    :title="title"
    :description="description"
    :close="closeButton && { size: 'xl', class: '-mt-2 -me-2.5 size-11 justify-center' }"
    :content="{ onOpenAutoFocus: focusSheet, onCloseAutoFocus: onClosed }"
    :ui="{
      content: 'mx-auto max-w-lg',
      container: 'px-5 pt-3 pb-8',
      header: 'items-start',
      title: 'text-[22px]/tight font-bold text-balance',
      description: 'mt-2 text-base/normal text-toned',
    }"
  >
    <template #body>
      <slot />
    </template>
    <template
      v-if="$slots.footer"
      #footer
    >
      <slot name="footer" />
    </template>
  </UDrawer>
</template>
