<script setup lang="ts">
import type { Ref } from 'vue';
import type { BrandOption } from '#shared/types/catalogue';

// The coffee form's brand. A name the list doesn't have can be added on the spot, which is how
// the real catalogue's brands arrive: the seed's are invented.
const brandId = defineModel<number | undefined>({ required: true });
const props = defineProps<{ brands: readonly BrandOption[]; error?: string }>();

const items = computed(() => props.brands.map(brand => ({ label: brand.name, value: brand.id })));
const creating: Ref<boolean> = shallowRef(false);
const typedName: Ref<string> = shallowRef('');
const root = useTemplateRef('root');

const startCreating = (name: string) => {
  typedName.value = name;
  creating.value = true;
};

// The dialog was opened from the list, which is gone by the time it closes.
const focusPicker = () => root.value?.querySelector<HTMLElement>('button')?.focus();
</script>

<template>
  <div ref="root">
    <SitePicker
      v-model="brandId"
      :label="$t('catalogue.brand')"
      :items="items"
      :placeholder="$t('catalogue.brandPlaceholder')"
      :search-placeholder="$t('catalogue.brandSearch')"
      :create-label="name => $t('catalogue.brandCreate', { name })"
      :error="error"
      required
      @create="startCreating"
    />
    <CatalogueBrandCreate
      v-model:open="creating"
      :typed-name="typedName"
      @created="brand => brandId = brand.id"
      @closed="focusPicker"
    />
  </div>
</template>
