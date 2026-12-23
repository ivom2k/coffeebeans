<script setup lang="ts">
import type { Ref } from 'vue';
import type { MyMachine } from '#shared/types/machine';

// "Minu masinad" on the account page. Renders only for a signed-in user, in the browser.
const { machines, status } = useMyMachines();
const adding: Ref<boolean> = shallowRef(false);
const editing: Ref<MyMachine | null> = shallowRef(null);
const heading = useTemplateRef('heading');

// A removed machine takes the button that opened its sheet with it, and the last machine an
// account may have takes "Lisa masin". Focus then goes to the list's heading.
const focusList = async () => {
  await nextTick();
  if (document.activeElement === document.body) {
    heading.value?.focus();
  }
};

// The server refuses a machine over the limit (shared/utils/machine.ts); at the limit the
// button gives way to the reason, so nobody picks a model only to be told no.
const max = maxMachinesPerAccount;
const atLimit = computed(() => !canAddMachine(machines.value.length));
</script>

<template>
  <section
    aria-labelledby="machines-heading"
    class="flex flex-col gap-3"
  >
    <div class="flex flex-col gap-1">
      <h2
        id="machines-heading"
        ref="heading"
        tabindex="-1"
        class="text-xl font-bold text-highlighted outline-none"
      >
        {{ $t('machine.title') }}
      </h2>
      <p class="text-sm/normal text-muted">
        {{ $t('machine.lead') }}
      </p>
    </div>

    <ul
      v-if="machines.length > 0"
      class="flex flex-col gap-3"
    >
      <li
        v-for="machine in machines"
        :key="machine.id"
        class="flex items-center justify-between gap-3 rounded-lg bg-default py-2 ps-4 pe-2 ring ring-default ring-inset"
      >
        <span class="flex min-w-0 flex-col gap-0.5 py-1.5">
          <span class="font-semibold text-highlighted">{{ machine.manufacturerName }} {{ machine.modelName }}</span>
          <span class="text-sm text-muted">
            <template v-if="machine.nickname">{{ machine.nickname }} · </template>{{ $t(`machineKind.${machine.kind}`) }}
          </span>
        </span>
        <UButton
          :label="$t('machine.edit')"
          :aria-label="$t('machine.editLabel', { name: `${machine.manufacturerName} ${machine.modelName}` })"
          variant="ghost"
          size="xl"
          class="h-11 shrink-0 text-[15px]"
          @click="editing = machine"
        />
      </li>
    </ul>
    <p
      v-else-if="status === 'success'"
      class="text-muted"
    >
      {{ $t('machine.none') }}
    </p>
    <p
      v-else-if="status === 'error'"
      role="alert"
      class="text-error"
    >
      {{ $t('machine.loadFailed') }}
    </p>

    <p
      v-if="atLimit"
      class="text-sm/normal text-muted"
    >
      {{ $t('machine.limitReached', max) }}
    </p>
    <UButton
      v-else
      :label="$t('machine.add')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="xl"
      block
      class="h-13 text-base"
      @click="adding = true"
    />

    <p class="text-sm text-muted">
      {{ $t('suggestion.machineMissing') }}
      <NuxtLinkLocale
        :to="{ path: '/soovita', query: { tyyp: 'masin' } }"
        class="inline-block py-3 font-semibold text-primary"
      >
        {{ $t('suggestion.title.MACHINE_MODEL') }}
      </NuxtLinkLocale>
    </p>

    <MachineAddDrawer
      v-model:open="adding"
      @settled="focusList"
    />
    <MachineEditDrawer
      v-model:machine="editing"
      @settled="focusList"
    />
  </section>
</template>
