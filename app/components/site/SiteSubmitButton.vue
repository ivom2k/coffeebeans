<script setup lang="ts">
// A form's submit button. While the form is on its way it says it is unavailable and a second
// press does nothing, but it isn't really disabled, as Nuxt UI's `loading` would make it: that
// drops keyboard focus, and after a failed send the user would start again from the top.
// Sized for a phone's full width; an admin form passes its own size, colour or `block`.
const props = defineProps<{ label: string; sending: boolean }>();

// Enter in a field presses this button too, so one check covers both ways to send.
const ignoreWhileSending = (event: MouseEvent) => {
  if (props.sending) {
    event.preventDefault();
  }
};
</script>

<template>
  <UButton
    type="submit"
    :label="label"
    :leading-icon="sending ? 'i-lucide-loader-circle' : undefined"
    :aria-disabled="sending || undefined"
    size="xl"
    block
    class="h-13.5 text-[17px]"
    :ui="{ leadingIcon: 'animate-spin' }"
    @click="ignoreWhileSending"
  />
</template>
