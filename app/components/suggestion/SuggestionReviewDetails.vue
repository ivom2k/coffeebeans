<script setup lang="ts">
import type { QueuedSuggestion } from '#shared/types/suggestion';
import { toHttpUrl } from '#shared/utils/httpUrl';

// What a user sent, as the admin reviews it: in the queue and beside the pre-filled coffee form.
// Everything here is the user's text, shown as text only. Their link becomes a link only through
// toHttpUrl(), checked again here although the server already did (CLAUDE.md § Access), and opens
// without a referrer, so the shop never learns the admin's address. The server sends a stored link
// that isn't http(s), one edited by hand, as no link at all.
const props = defineProps<{ suggestion: QueuedSuggestion }>();

const { t } = useI18n();

const link = computed(() => (props.suggestion.type === 'COFFEE_BEAN' ? toHttpUrl(props.suggestion.details.url) : null));
const photoUrl = computed(() => `/api/admin/suggestions/${props.suggestion.id}/photo`);

const machineKind = computed(() => {
  if (props.suggestion.type !== 'MACHINE_MODEL') {
    return null;
  }
  const { kind } = props.suggestion.details;
  return kind === null ? t('suggestionQueue.kindUnknown') : t(`machineKind.${kind}`);
});
</script>

<template>
  <div class="flex flex-wrap gap-5">
    <!-- The photo keeps its own shape at this height; the button opens it as large as the screen
         allows, where the EAN can be read. -->
    <CoffeePhoto
      v-if="suggestion.hasPhoto"
      :src="photoUrl"
      :alt="$t('suggestionQueue.photoAlt')"
      eager
      class="h-44 rounded-md bg-muted"
    />

    <dl class="flex min-w-48 flex-1 flex-col gap-2.5 text-[15px]">
      <template v-if="suggestion.type === 'COFFEE_BEAN'">
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.name') }}
          </dt>
          <dd class="font-semibold wrap-anywhere">
            {{ suggestion.details.name ?? '—' }}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.link') }}
          </dt>
          <dd class="wrap-anywhere">
            <a
              v-if="link"
              :href="link"
              target="_blank"
              rel="noopener noreferrer nofollow"
              referrerpolicy="no-referrer"
              class="text-primary underline underline-offset-2 hover:decoration-2"
            >{{ link }}<span class="sr-only"> {{ $t('suggestionQueue.opensNewTab') }}</span></a>
            <span
              v-else
              class="text-muted"
            >—</span>
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.photo') }}
          </dt>
          <dd>{{ suggestion.hasPhoto ? $t('suggestionQueue.photoGoes') : $t('suggestionQueue.noPhoto') }}</dd>
        </div>
      </template>
      <template v-else>
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.manufacturer') }}
          </dt>
          <dd class="font-semibold wrap-anywhere">
            {{ suggestion.details.manufacturer || '—' }}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.model') }}
          </dt>
          <dd class="font-semibold wrap-anywhere">
            {{ suggestion.details.model || '—' }}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted">
            {{ $t('suggestionQueue.kind') }}
          </dt>
          <dd>{{ machineKind }}</dd>
        </div>
      </template>
    </dl>
  </div>
</template>
