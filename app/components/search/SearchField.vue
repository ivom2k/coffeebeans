<script setup lang="ts">
import type { Ref } from 'vue';

const props = defineProps<{ initialQuery?: string }>();
const emit = defineEmits<{ resubmit: [] }>();

const localePath = useLocalePath();
const query: Ref<string> = shallowRef(props.initialQuery ?? '');
const field = useTemplateRef('field');
const inputId = useId();

// Back and forward on the search page change the query without remounting this field.
watch(() => props.initialQuery, (value) => {
  query.value = value ?? '';
});

// An empty search means "show me everything", and that is the ranked list. The same query
// again leaves the URL as it is, so nothing would load or be announced; the search page is
// told instead, and says the outcome again.
const submit = async () => {
  const q = query.value.trim();
  if (q && q === props.initialQuery) {
    emit('resubmit');
    return;
  }
  await navigateTo(q ? { path: localePath('/otsing'), query: { q } } : localePath('/'));
};

// Clears the field and puts the cursor back for a new query, on every page: a clear button
// that left the page would close the phone's keyboard just when the user wants to type.
// The back link above the search page leads to the ranked list, and so does an empty search.
const clear = () => {
  query.value = '';
  field.value?.inputRef?.focus();
};
</script>

<template>
  <!-- A plain GET form: before hydration, or without JavaScript, the browser submits it
       and the search page renders on the server. -->
  <form
    role="search"
    :action="localePath('/otsing')"
    method="get"
    class="flex flex-col gap-1.5"
    @submit.prevent="submit"
  >
    <!-- A label that stays in view: the placeholder is gone once the user types. Styled like
         the ranking filter's "Röstiaste". -->
    <label
      :for="inputId"
      class="text-sm font-semibold text-muted"
    >
      {{ $t('search.label') }}
    </label>
    <!-- Autocorrect off: brand names aren't dictionary words, and the search already
         forgives typos. The placeholder is a hint, in text-muted (6.3:1) rather than Nuxt
         UI's text-dimmed (2.6:1 on white). -->
    <UInput
      :id="inputId"
      ref="field"
      v-model="query"
      name="q"
      type="search"
      enterkeyhint="search"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="none"
      spellcheck="false"
      :placeholder="$t('search.placeholder')"
      size="xl"
      class="w-full"
      :ui="{ base: ['h-13 rounded-md ps-3.5 placeholder:text-muted', query ? 'pe-24' : 'pe-13'], trailing: 'gap-0 pe-1' }"
    >
      <template #trailing>
        <!-- 44 px, like the canvas: big enough to hit with a thumb. The focus ring sits
             right on the button, without the usual gap, so it stays inside the field. -->
        <UButton
          v-if="query"
          type="button"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xl"
          class="size-11 justify-center focus-visible:outline-offset-0"
          :aria-label="$t('search.clear')"
          @click="clear"
        />
        <UButton
          type="submit"
          icon="i-lucide-search"
          color="primary"
          variant="ghost"
          size="xl"
          class="size-11 justify-center focus-visible:outline-offset-0"
          :aria-label="$t('search.submit')"
        />
      </template>
    </UInput>
  </form>
</template>
