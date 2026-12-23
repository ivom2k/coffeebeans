<script setup lang="ts">
import type { Ref } from 'vue';
import type { MyMachine } from '#shared/types/machine';

// Open while a machine is set. Only the nickname changes: a different machine is a new entry.
const machine = defineModel<MyMachine | null>('machine', { required: true });
// Saved or removed, and the sheet is gone, so focus can move.
const emit = defineEmits<{ settled: [] }>();

const { t } = useI18n();
const toast = useToast();
const { announce } = useOutcomeAnnouncer();
const { rename, remove } = useMyMachineActions();

// Kept after the model clears, so the title doesn't vanish while the drawer slides away.
const shown: Ref<MyMachine | null> = shallowRef(null);
const nickname: Ref<string> = shallowRef('');
const saving: Ref<boolean> = shallowRef(false);
const failure: Ref<string | null> = shallowRef(null);
const sheet = useTemplateRef('sheet');

watch(machine, (current) => {
  if (current) {
    shown.value = current;
    nickname.value = current.nickname ?? '';
    failure.value = null;
  }
}, { immediate: true });

const open = computed({
  get: () => machine.value !== null,
  set: (isOpen: boolean) => {
    if (!isOpen) {
      machine.value = null;
    }
  },
});

const run = async (change: (id: number) => Promise<void>, outcome: 'saved' | 'removed') => {
  const changed = machine.value;
  if (!changed || saving.value) {
    return;
  }
  // The sheet can be closed mid-save, and opened again for another machine.
  const stillShown = () => machine.value?.id === changed.id;
  const otherShown = () => machine.value !== null && !stillShown();
  saving.value = true;
  failure.value = null;
  try {
    await change(changed.id);
    const report = () => {
      emit('settled');
      void announce(t(`machine.${outcome}`, { name: `${changed.manufacturerName} ${changed.modelName}` }));
    };
    if (otherShown()) {
      report();
    } else {
      machine.value = null;
      sheet.value?.whenClosed(report);
    }
  } catch {
    if (stillShown()) {
      failure.value = t('machine.saveFailed');
    } else {
      toast.add({ title: t('machine.saveFailed'), color: 'error', icon: 'i-lucide-circle-alert' });
    }
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <SiteSheet
    ref="sheet"
    v-model:open="open"
    :title="shown ? `${shown.manufacturerName} ${shown.modelName}` : ''"
    :description="shown ? $t(`machineKind.${shown.kind}`) : ''"
  >
    <form
      class="flex flex-col gap-4"
      @submit.prevent="run(id => rename(id, nickname), 'saved')"
    >
      <MachineNicknameField
        v-model="nickname"
        :readonly="saving"
      />
      <p
        v-if="failure"
        role="alert"
        class="text-sm text-error"
      >
        {{ failure }}
      </p>
      <SiteSubmitButton
        :label="$t('machine.save')"
        :sending="saving"
        class="mt-1"
      />
      <!-- No confirmation: ratings made with the machine keep it. Not really disabled while a
           change is on its way, like the button above, so it keeps focus. -->
      <UButton
        :label="$t('machine.remove')"
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        size="xl"
        block
        class="h-13"
        :aria-disabled="saving || undefined"
        @click="run(remove, 'removed')"
      />
    </form>
  </SiteSheet>
</template>
