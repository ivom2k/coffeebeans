<script setup lang="ts">
import type { Ref } from 'vue';
import { maxFeedbackLength } from '#shared/utils/feedback';

// The feedback sheet from the UI canvas, opened from the footer of every public page. Those pages
// are cached for everyone, so it renders closed and the same for all, and talks to the server
// only when sent. The canvas's second tab, "Soovita kohvi", is a link to that page.
const open = defineModel<boolean>('open', { required: true });

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const toast = useToast();

const message: Ref<string> = shallowRef('');
// The honeypot. People never see or reach it; a bot that fills in every field gives itself away.
const website: Ref<string> = shallowRef('');
const sending: Ref<boolean> = shallowRef(false);
const missing: Ref<boolean> = shallowRef(false);
const failure: Ref<string | null> = shallowRef(null);
const field = useTemplateRef('field');

watch(message, () => {
  missing.value = false;
});
// An error belongs to the visit that caused it. The draft stays.
watch(open, () => {
  missing.value = false;
  failure.value = null;
});

const send = async () => {
  const sent = message.value;
  failure.value = null;
  if (sent.trim() === '') {
    missing.value = true;
    await nextTick();
    field.value?.textareaRef?.focus();
    return;
  }
  sending.value = true;
  try {
    // The path without its query: the server keeps no more than that either.
    await $fetch('/api/feedback', {
      method: 'POST',
      body: { message: sent, pagePath: route.path, website: website.value },
    });
    // Back can close the sheet mid-send; text typed after reopening it is a new, unsent message.
    if (message.value === sent) {
      message.value = '';
      open.value = false;
    }
    toast.add({ title: t('feedback.sent'), color: 'success', icon: 'i-lucide-check' });
  } catch (error) {
    failure.value = statusCodeOf(error) === 429 ? t('feedback.tooMany') : t('feedback.failed');
    // Back closes the sheet while the message is still on its way, and the error with it.
    if (!open.value) {
      toast.add({ title: failure.value, color: 'error', icon: 'i-lucide-circle-alert' });
    }
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <SiteSheet
    v-model:open="open"
    :title="$t('feedback.title')"
  >
    <!-- Looks like the canvas's two tabs; the second leads to the suggestion page, which takes
         machines too. The footer's full text doesn't fit half a phone's width. -->
    <div class="mb-4 flex rounded-md bg-elevated p-1">
      <span
        aria-current="true"
        class="flex h-11 flex-1 items-center justify-center rounded-sm bg-default text-[15px] font-semibold text-highlighted shadow-xs forced-colors:border"
      >
        {{ $t('feedback.open') }}
      </span>
      <UButton
        :to="localePath('/soovita')"
        :label="$t('suggestion.openShort')"
        :aria-label="$t('suggestion.open')"
        color="neutral"
        variant="ghost"
        class="h-11 flex-1 justify-center text-[15px] text-toned"
        @click="open = false"
      />
    </div>
    <form
      class="relative flex flex-col gap-2"
      novalidate
      @submit.prevent="send"
    >
      <UFormField
        :label="$t('feedback.message')"
        name="message"
        size="xl"
        :help="missing ? undefined : $t('feedback.noAccount')"
        :error="missing ? $t('feedback.missing') : undefined"
        :ui="{ label: 'font-semibold', help: 'text-sm', error: 'text-sm' }"
      >
        <UTextarea
          ref="field"
          v-model="message"
          :rows="5"
          :maxlength="maxFeedbackLength"
          :placeholder="$t('feedback.placeholder')"
          required
          autoresize
          class="w-full"
        />
        <template #help="{ help }">
          <span class="flex justify-between gap-3">
            <span>{{ help }}</span>
            <span>{{ $t('feedback.count', { count: message.length, max: maxFeedbackLength }) }}</span>
          </span>
        </template>
      </UFormField>
      <input
        v-model="website"
        type="text"
        name="website"
        tabindex="-1"
        autocomplete="off"
        aria-hidden="true"
        class="absolute left-[-9999px] size-px"
      >
      <p
        v-if="failure"
        role="alert"
        class="text-sm text-error"
      >
        {{ failure }}
      </p>
      <SiteSubmitButton
        :label="$t('feedback.send')"
        :sending="sending"
        class="mt-2"
      />
    </form>
  </SiteSheet>
</template>
