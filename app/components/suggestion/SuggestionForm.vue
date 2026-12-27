<script setup lang="ts">
import type { Ref } from 'vue';
import type { SuggestionInput, SuggestionType } from '#shared/types/suggestion';
import { suggestionFieldLengths, suggestionProblems, type SuggestionField } from '#shared/utils/suggestion';

// The suggestion form from the UI canvas, for a signed-in user, in the browser only. Coffee: at
// least one of a name, a link and a price-tag photo (decisions log §4). Machine: manufacturer and
// model. The server checks all of it again; these checks only save a round trip.
const type = defineModel<SuggestionType>('type', { required: true });
const emit = defineEmits<{ sent: [] }>();

const { t } = useI18n();
const toast = useToast();
const { announce } = useOutcomeAnnouncer();
const form = useTemplateRef('form');

const name: Ref<string> = shallowRef('');
const url: Ref<string> = shallowRef('');
const photo: Ref<File | null> = shallowRef(null);
const preparingPhoto: Ref<boolean> = shallowRef(false);
const manufacturer: Ref<string> = shallowRef('');
const model: Ref<string> = shallowRef('');
const kind: Ref<'AUTOMATIC' | 'PORTAFILTER' | null> = shallowRef(null);
const sending: Ref<boolean> = shallowRef(false);
const failure: Ref<string | null> = shallowRef(null);
// The user can leave the page while the suggestion is on its way.
const left: Ref<boolean> = shallowRef(false);
onBeforeUnmount(() => {
  left.value = true;
});

const typeOptions = computed(() => (['COFFEE_BEAN', 'MACHINE_MODEL'] as const)
  .map(value => ({ value, label: t(`suggestion.type.${value}`) })));
const kindOptions = computed(() => (['AUTOMATIC', 'PORTAFILTER'] as const)
  .map(value => ({ value, label: t(`machineKind.${value}`) })));

const problems = computed(() => suggestionProblems({
  type: type.value,
  name: name.value,
  url: url.value,
  hasPhoto: photo.value !== null,
  manufacturer: manufacturer.value,
  model: model.value,
}));

const fieldOf = (field: SuggestionField) => form.value?.querySelector<HTMLElement>(`[name="${field}"]`) ?? null;

// A problem shows once the form is sent, never while the user is still typing, and goes as soon
// as it is put right.
const shown: Ref<readonly SuggestionField[]> = shallowRef([]);
watch(problems, (current) => {
  shown.value = shown.value.filter(field => current.includes(field));
});
const errors = computed(() => ({
  name: shown.value.includes('name') ? t('suggestion.needsSomething') : undefined,
  url: shown.value.includes('url') ? t('suggestion.linkInvalid') : undefined,
  manufacturer: shown.value.includes('manufacturer') ? t('suggestion.manufacturerMissing') : undefined,
  model: shown.value.includes('model') ? t('suggestion.modelMissing') : undefined,
}));

// Half a link is worth saying when the user leaves the field, not only on sending. A moment later,
// though: the message pushes the buttons below it down, and shown at once it would move the one
// being pressed out from under the pointer. Focus is on the next field by then, so a screen reader
// is told, after it has read that one.
const pause = () => new Promise(resolve => setTimeout(resolve, 500));
const checkLink = async () => {
  do {
    await pause();
  } while (document.documentElement.matches(':active'));
  const back = document.activeElement === fieldOf('url');
  if (!left.value && !back && problems.value.includes('url') && !shown.value.includes('url')) {
    shown.value = [...shown.value, 'url'];
    void announce(t('suggestion.linkInvalid'));
  }
};

const details = (): SuggestionInput => (type.value === 'COFFEE_BEAN'
  ? { suggestionType: 'COFFEE_BEAN', name: name.value.trim() || null, url: url.value.trim() || null }
  : { suggestionType: 'MACHINE_MODEL', manufacturer: manufacturer.value.trim(), model: model.value.trim(), kind: kind.value });

// What each refusal means for the user, by its status and the server's reason.
const failureMessage = (error: unknown): string => {
  const reason = failureReasonOf(error);
  switch (statusCodeOf(error)) {
    case 409:
      return t('suggestion.errors.accountLimit');
    case 429:
      // The same account's previous upload is still arriving, from another tab: not "too many".
      return reason === 'inProgress' ? t('suggestion.errors.busy') : t('suggestion.errors.tooMany');
    case 503:
      if (reason === 'photoQueueFull') {
        return t('suggestion.errors.photoQueueFull');
      }
      return reason === 'queueFull' ? t('suggestion.errors.queueFull') : t('suggestion.errors.busy');
    case 413:
      return t('suggestion.photoTooLarge');
    case 422:
      return t('suggestion.errors.photoUnsupported');
    case 400:
      return reason === 'empty' ? t('suggestion.needsSomething') : t('suggestion.errors.invalid');
    default:
      return t('suggestion.errors.failed');
  }
};

// Shows what is missing and moves focus to the first of it. Sent with Enter from that very field,
// focus has nowhere to move, so a screen reader is told instead.
const showProblems = async (first: SuggestionField) => {
  shown.value = problems.value;
  await nextTick();
  const field = fieldOf(first);
  if (field && field === document.activeElement) {
    void announce(errors.value[first] ?? '');
  } else {
    field?.focus();
  }
};

const photoReady = () => new Promise<void>((resolve) => {
  watch(preparingPhoto, () => resolve(), { once: true });
});

const send = async () => {
  failure.value = null;
  if (type.value === 'COFFEE_BEAN' && preparingPhoto.value) {
    sending.value = true;
    await photoReady();
    sending.value = false;
    // It turned out too large and says so: the user decides whether to send without it.
    if (photo.value === null) {
      return;
    }
  }
  const [firstProblem] = problems.value;
  if (firstProblem) {
    await showProblems(firstProblem);
    return;
  }
  sending.value = true;
  // A FormData body: the browser sets the multipart type and its boundary itself.
  const body = new FormData();
  body.append('details', JSON.stringify(details()));
  if (type.value === 'COFFEE_BEAN' && photo.value) {
    body.append('photo', photo.value);
  }
  try {
    await $fetch('/api/me/suggestions', { method: 'POST', body });
    if (left.value) {
      toast.add({ title: t('suggestion.sentTitle'), color: 'success', icon: 'i-lucide-check' });
    }
    emit('sent');
  } catch (error) {
    failure.value = failureMessage(error);
    if (left.value) {
      toast.add({ title: failure.value, color: 'error', icon: 'i-lucide-circle-alert' });
    }
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <form
    ref="form"
    class="flex flex-col gap-5"
    novalidate
    @submit.prevent="send"
  >
    <RatingSegmentControl
      v-model="type"
      :options="typeOptions"
      :label="$t('suggestion.typeGroup')"
      :clearable="false"
    />

    <template v-if="type === 'COFFEE_BEAN'">
      <div class="flex flex-col gap-2">
        <UFormField
          :label="$t('suggestion.name')"
          name="name"
          size="xl"
          :error="errors.name"
          :ui="{ label: 'font-semibold' }"
        >
          <UInput
            v-model="name"
            :maxlength="suggestionFieldLengths.name"
            :placeholder="$t('suggestion.namePlaceholder')"
            v-bind="nameInput"
            enterkeyhint="send"
            class="w-full"
            :ui="{ base: 'h-13' }"
          />
        </UFormField>
        <SuggestionDuplicates :query="name" />
      </div>

      <UFormField
        :label="$t('suggestion.link')"
        name="url"
        size="xl"
        :error="errors.url"
        :ui="{ label: 'font-semibold' }"
      >
        <UInput
          v-model="url"
          type="url"
          inputmode="url"
          :maxlength="suggestionFieldLengths.url"
          placeholder="https://"
          v-bind="codeInput"
          enterkeyhint="send"
          class="w-full"
          :ui="{ base: 'h-13' }"
          @blur="checkLink"
        />
      </UFormField>

      <SuggestionPhoto
        v-model="photo"
        v-model:preparing="preparingPhoto"
      />
    </template>

    <template v-else>
      <UFormField
        :label="$t('suggestion.manufacturer')"
        name="manufacturer"
        size="xl"
        :error="errors.manufacturer"
        required
        :ui="{ label: 'font-semibold' }"
      >
        <UInput
          v-model="manufacturer"
          :maxlength="suggestionFieldLengths.manufacturer"
          :placeholder="$t('suggestion.manufacturerPlaceholder')"
          v-bind="nameInput"
          enterkeyhint="send"
          required
          class="w-full"
          :ui="{ base: 'h-13' }"
        />
      </UFormField>
      <UFormField
        :label="$t('suggestion.model')"
        name="model"
        size="xl"
        :error="errors.model"
        required
        :ui="{ label: 'font-semibold' }"
      >
        <UInput
          v-model="model"
          :maxlength="suggestionFieldLengths.model"
          :placeholder="$t('suggestion.modelPlaceholder')"
          v-bind="nameInput"
          enterkeyhint="send"
          required
          class="w-full"
          :ui="{ base: 'h-13' }"
        />
      </UFormField>
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-3">
          <span
            id="suggestion-kind-label"
            class="font-semibold text-highlighted"
          >{{ $t('suggestion.kind') }} <span class="font-normal text-muted">({{ $t('common.optional') }})</span></span>
          <!-- The negative margin keeps the row as low as its text, so nothing moves when it shows. -->
          <RatingClearButton
            v-model="kind"
            :label="$t('suggestion.kind')"
            labelled-by="suggestion-kind-label"
            class="-my-2.5"
          />
        </div>
        <RatingSegmentControl
          v-model="kind"
          :options="kindOptions"
          labelled-by="suggestion-kind-label"
          variant="chips"
        />
      </div>
    </template>

    <p
      v-if="failure"
      role="alert"
      class="text-sm text-error"
    >
      {{ failure }}
    </p>
    <SiteSubmitButton
      :label="$t('suggestion.send')"
      :sending="sending"
    />
  </form>
</template>
