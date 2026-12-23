<script setup lang="ts">
// "Nimi" in both machine sheets. Autocomplete is off because `nickname` is also a browser's name
// for a person's own nickname, and it would offer that.
const nickname = defineModel<string>({ required: true });
// Set while the form is on its way: text typed then would be lost when the sheet closes. Read-only
// rather than disabled, which would drop focus.
defineProps<{ readonly: boolean }>();
</script>

<template>
  <UFormField
    :label="$t('machine.nickname')"
    :hint="$t('common.optional')"
    name="nickname"
  >
    <UInput
      v-model="nickname"
      maxlength="50"
      :placeholder="$t('machine.nicknamePlaceholder')"
      autocomplete="off"
      enterkeyhint="done"
      :readonly="readonly"
      size="xl"
      class="w-full"
      :ui="{ base: 'h-13' }"
    />
  </UFormField>
</template>
