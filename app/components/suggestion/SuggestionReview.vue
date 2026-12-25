<script setup lang="ts">
import type { Ref } from 'vue';
import type { MachineCatalogueConflict, MachineCatalogueInput } from '#shared/types/machine';
import type { MarkDuplicateRequest, RejectSuggestionRequest } from '#shared/types/suggestion';

// One waiting suggestion in the admin queue, from the UI canvas (Admin-ettepanekud): what the user
// sent, what the catalogue already holds that looks like it, and the three outcomes. Mounted
// afresh for each choice in the list.
const props = defineProps<{ id: number; focusOnLoad: boolean }>();
const emit = defineEmits<{ settled: [id: number] }>();

const { t } = useI18n();
const toast = useToast();
const { formatDate } = useFormatters();
const panelId = useId();

const localePath = useLocalePath();

const { suggestion, status, error } = useSuggestionForReview(props.id);
// Gone from the queue since the list was loaded, reviewed in another tab: say so and move on,
// rather than leave a choice that can only show "not found".
watch(error, (failure) => {
  if (failure?.statusCode === 404) {
    toast.add({ title: t('suggestionQueue.alreadyReviewed'), color: 'warning', icon: 'i-lucide-info' });
    emit('settled', props.id);
  }
});

type Panel = 'approveMachine' | 'duplicate' | 'reject';
const open: Ref<Panel | null> = shallowRef(null);
const duplicateOf: Ref<number | undefined> = shallowRef(undefined);
const saving: Ref<boolean> = shallowRef(false);
const machineConflict: Ref<MachineCatalogueConflict | null> = shallowRef(null);

const heading = useTemplateRef('heading');
// A choice made in the list moves focus here once the suggestion has loaded, so a keyboard or
// screen-reader user lands on what they chose, also when the list sits above it on a phone.
watch(heading, (element) => {
  if (element && props.focusOnLoad) {
    element.focus();
  }
});

const title = computed(() => (suggestion.value ? queuedTitle(suggestion.value) ?? t('suggestion.photoOnly') : ''));

// A save that failed says so in the form it was sent from, until the next try.
const failed: Ref<boolean> = shallowRef(false);
let left = false;
onBeforeUnmount(() => {
  left = true;
});

const show = (panel: Panel | null) => {
  open.value = panel;
  failed.value = false;
  machineConflict.value = null;
};
const toggle = (panel: Panel) => {
  show(open.value === panel ? null : panel);
};

// "Vali see" in the similar list opens "Juba olemas" with that record chosen.
const duplicateForm = useTemplateRef('duplicateForm');
const chooseSimilar = async (recordId: number) => {
  duplicateOf.value = recordId;
  if (open.value !== 'duplicate') {
    show('duplicate');
  }
  await nextTick();
  duplicateForm.value?.focusPicker();
};

// One place for every outcome's answer: done, already done elsewhere, explained on the form, or a
// failure to retry. A toast says that one only if the form is gone by then.
const decide = async (action: () => Promise<void>, done: string, explain?: (failure: unknown) => boolean) => {
  const sentFrom = open.value;
  saving.value = true;
  try {
    await action();
    toast.add({ title: done, color: 'success', icon: 'i-lucide-check' });
    emit('settled', props.id);
  } catch (failure) {
    if (failureReasonOf(failure) === 'alreadyReviewed') {
      toast.add({ title: t('suggestionQueue.alreadyReviewed'), color: 'warning', icon: 'i-lucide-info' });
      emit('settled', props.id);
    } else if (left || open.value !== sentFrom) {
      toast.add({ title: t('suggestionQueue.failed'), color: 'error', icon: 'i-lucide-circle-alert' });
    } else if (!explain?.(failure)) {
      failed.value = true;
    }
  } finally {
    saving.value = false;
  }
};

const machineConflictReasons = ['manufacturerNameTaken', 'manufacturerSlugTaken', 'modelNameTaken', 'modelSlugTaken'] as const;
const isMachineConflictReason = (reason: string | null): reason is MachineCatalogueConflict['reason'] =>
  machineConflictReasons.some(known => known === reason);

// A 409 from the approve form names what is taken, which the form shows on that field.
const explainMachineConflict = (failure: unknown): boolean => {
  const reason = failureReasonOf(failure);
  machineConflict.value = statusCodeOf(failure) === 409 && isMachineConflictReason(reason) ? { reason } : null;
  return machineConflict.value !== null;
};

const markDuplicate = (target: MarkDuplicateRequest) =>
  decide(() => markSuggestionDuplicate(props.id, target), t('suggestionQueue.done.duplicate'));
const reject = (input: RejectSuggestionRequest) =>
  decide(() => rejectSuggestion(props.id, input), t('suggestionQueue.done.rejected'));
const approveMachine = (input: MachineCatalogueInput) => {
  machineConflict.value = null;
  return decide(() => approveMachineSuggestion(props.id, input), t('suggestionQueue.done.machineAdded'), explainMachineConflict);
};
</script>

<template>
  <div class="flex min-w-0 flex-col gap-5 rounded-2xl bg-default p-5 ring ring-default ring-inset lg:p-6">
    <AdminLoad
      :status="status"
      :error="error"
      :not-found-text="$t('suggestionQueue.notFound')"
    >
      <template v-if="suggestion">
        <div class="flex flex-col gap-1">
          <span class="text-sm text-muted">
            {{ $t(`suggestionQueue.kindOf.${suggestion.type}`) }} · <time :datetime="suggestion.createdAt">{{ formatDate(suggestion.createdAt) }}</time>
          </span>
          <h2
            ref="heading"
            tabindex="-1"
            class="text-[22px]/tight font-bold wrap-anywhere text-highlighted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {{ title }}
          </h2>
        </div>

        <SuggestionReviewDetails :suggestion="suggestion" />

        <div class="flex flex-col gap-2">
          <h3 class="text-[15px] font-bold text-highlighted">
            {{ $t('suggestionQueue.similar') }}
          </h3>
          <p
            v-if="suggestion.similar.length === 0"
            class="text-sm text-muted"
          >
            {{ $t('suggestionQueue.similarNone') }}
          </p>
          <ul
            v-else
            class="flex flex-col gap-1.5"
          >
            <template v-if="suggestion.type === 'COFFEE_BEAN'">
              <li
                v-for="coffee in suggestion.similar"
                :key="coffee.id"
                class="flex min-h-11 items-center justify-between gap-3 rounded-md bg-muted py-1 ps-3 pe-1"
              >
                <span class="min-w-0 wrap-anywhere">
                  {{ coffee.brandName }} <strong>{{ coffee.name }}</strong>
                  <UBadge
                    v-if="coffee.status !== 'PUBLISHED'"
                    :label="$t(`catalogue.status.${coffee.status}`)"
                    color="neutral"
                    variant="soft"
                    size="sm"
                    class="ms-1 align-middle"
                  />
                </span>
                <UButton
                  :label="$t('suggestionQueue.chooseThis')"
                  :aria-label="$t('suggestionQueue.chooseThisNamed', { name: `${coffee.brandName} ${coffee.name}` })"
                  variant="ghost"
                  class="min-h-10 shrink-0"
                  @click="chooseSimilar(coffee.id)"
                />
              </li>
            </template>
            <template v-else>
              <li
                v-for="model in suggestion.similar"
                :key="model.modelId"
                class="flex min-h-11 items-center justify-between gap-3 rounded-md bg-muted py-1 ps-3 pe-1"
              >
                <span class="min-w-0 wrap-anywhere">
                  {{ model.manufacturerName }} <strong>{{ model.modelName }}</strong>
                </span>
                <UButton
                  :label="$t('suggestionQueue.chooseThis')"
                  :aria-label="$t('suggestionQueue.chooseThisNamed', { name: `${model.manufacturerName} ${model.modelName}` })"
                  variant="ghost"
                  class="min-h-10 shrink-0"
                  @click="chooseSimilar(model.modelId)"
                />
              </li>
            </template>
          </ul>
        </div>

        <div
          role="group"
          :aria-label="$t('suggestionQueue.actions.label')"
          class="flex flex-wrap gap-2"
        >
          <UButton
            v-if="suggestion.type === 'COFFEE_BEAN'"
            :to="localePath(`/admin/kohvid/uus?ettepanek=${suggestion.id}`)"
            :label="$t('suggestionQueue.actions.add')"
            size="xl"
            class="h-12"
          />
          <UButton
            v-else
            :label="$t('suggestionQueue.actions.add')"
            :aria-expanded="open === 'approveMachine'"
            :aria-controls="`${panelId}-panel`"
            size="xl"
            class="h-12"
            @click="toggle('approveMachine')"
          />
          <UButton
            :label="$t('suggestionQueue.actions.exists')"
            :aria-expanded="open === 'duplicate'"
            :aria-controls="`${panelId}-panel`"
            color="neutral"
            variant="outline"
            size="xl"
            class="h-12"
            @click="toggle('duplicate')"
          />
          <UButton
            :label="$t('suggestionQueue.actions.reject')"
            :aria-expanded="open === 'reject'"
            :aria-controls="`${panelId}-panel`"
            color="error"
            variant="soft"
            size="xl"
            class="h-12"
            @click="toggle('reject')"
          />
        </div>

        <div :id="`${panelId}-panel`">
          <SuggestionMachineForm
            v-if="open === 'approveMachine' && suggestion.type === 'MACHINE_MODEL'"
            :details="suggestion.details"
            :saving="saving"
            :conflict="machineConflict"
            :failed="failed"
            @attempt="failed = false"
            @submit="approveMachine"
          />
          <SuggestionDuplicateForm
            v-else-if="open === 'duplicate'"
            ref="duplicateForm"
            v-model="duplicateOf"
            :type="suggestion.type"
            :has-photo="suggestion.hasPhoto"
            :saving="saving"
            :failed="failed"
            @attempt="failed = false"
            @submit="markDuplicate"
          />
          <SuggestionRejectForm
            v-else-if="open === 'reject'"
            :type="suggestion.type"
            :saving="saving"
            :failed="failed"
            @attempt="failed = false"
            @submit="reject"
          />
        </div>
      </template>
    </AdminLoad>
  </div>
</template>
