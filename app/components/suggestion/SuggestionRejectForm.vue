<script setup lang="ts">
import type { Ref } from 'vue';
import type { RejectSuggestionRequest, SuggestionReviewReason, SuggestionType } from '#shared/types/suggestion';
import { maxReviewNoteLength, reviewNoteRequired, reviewReasonsFor } from '#shared/utils/suggestion';

// "Ei lisa": a reason, and a note the author sees. Only the reasons that suit the type, and "Muu
// põhjus" needs a note, since on its own it tells the author nothing (decisions log §6). The
// server checks both again.
const props = defineProps<{ type: SuggestionType; saving: boolean; failed: boolean }>();
const emit = defineEmits<{ attempt: []; submit: [input: RejectSuggestionRequest] }>();

const { t } = useI18n();
const id = useId();

const reason: Ref<SuggestionReviewReason | undefined> = shallowRef(undefined);
const note: Ref<string> = shallowRef('');
const form = useTemplateRef('form');

const reasons = computed(() => reviewReasonsFor(props.type).map(value => ({ value, label: t(`suggestion.reason.${value}`) })));
const noteNeeded = computed(() => reason.value !== undefined && reviewNoteRequired(reason.value));

const fields = ['reason', 'note'] as const;
type Field = (typeof fields)[number];
const selectors: Readonly<Record<Field, string>> = { reason: '[role="radio"]', note: '[name="note"]' };

const { shown, check } = useFormProblems<Field>({
  problems: () => {
    const isProblem = { reason: reason.value === undefined, note: noteNeeded.value && note.value.trim() === '' };
    return fields.filter(field => isProblem[field]);
  },
  fieldOf: field => form.value?.querySelector<HTMLElement>(selectors[field]),
});
const errors = computed(() => ({
  reason: shown.value.includes('reason') ? t('suggestionQueue.reject.reasonMissing') : undefined,
  note: shown.value.includes('note') ? t('suggestionQueue.reject.noteMissing') : undefined,
}));

const submit = async () => {
  emit('attempt');
  if (await check() && reason.value !== undefined) {
    emit('submit', { reason: reason.value, note: note.value.trim() || null });
  }
};
</script>

<template>
  <form
    ref="form"
    class="flex flex-col gap-4 rounded-lg bg-muted p-4"
    :aria-labelledby="`${id}-title`"
    novalidate
    @submit.prevent="submit"
  >
    <h3
      :id="`${id}-title`"
      class="sr-only"
    >
      {{ $t('suggestionQueue.actions.reject') }}
    </h3>
    <UFormField
      :error="errors.reason"
      required
    >
      <URadioGroup
        v-model="reason"
        :items="reasons"
        :legend="$t('suggestionQueue.reject.reason')"
        name="reason"
        size="lg"
        required
        :ui="{ legend: 'mb-2 text-[15px] font-bold text-highlighted', item: 'min-h-11 items-center' }"
      />
      <!-- An alert as well as the group's description: not every screen reader reads a group's. -->
      <template
        v-if="errors.reason"
        #error
      >
        <span role="alert">{{ errors.reason }}</span>
      </template>
    </UFormField>
    <UFormField
      :label="$t('suggestionQueue.reject.note')"
      :hint="noteNeeded ? $t('suggestionQueue.reject.noteRequired') : $t('suggestionQueue.reject.noteOptional')"
      :error="errors.note"
      :required="noteNeeded"
      name="note"
      size="lg"
    >
      <UTextarea
        v-model="note"
        :maxlength="maxReviewNoteLength"
        :rows="3"
        :required="noteNeeded"
        autoresize
        class="w-full"
      />
    </UFormField>
    <p
      v-if="failed"
      role="alert"
      class="text-sm text-error"
    >
      {{ $t('suggestionQueue.failed') }}
    </p>
    <SiteSubmitButton
      :label="$t('suggestionQueue.reject.confirm')"
      :sending="saving"
      :block="false"
      color="error"
      class="h-12 self-start text-base"
    />
  </form>
</template>
