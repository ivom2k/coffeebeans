<script setup lang="ts">
import type { Ref } from 'vue';
import type { BrandOption } from '#shared/types/catalogue';

// The coffee form's brand. A brand the list doesn't have can be added on the spot, which is how
// the real catalogue's brands arrive: the seed's are invented. The button under the field starts
// from an empty name, the option in the list from the one that was searched for.
const brandId = defineModel<number | undefined>({ required: true });
const props = defineProps<{ brands: readonly BrandOption[]; error?: string }>();

const items = computed(() => props.brands.map(brand => ({ label: brand.name, value: brand.id })));
const creating: Ref<boolean> = shallowRef(false);
const typedName: Ref<string> = shallowRef('');
const root = useTemplateRef('root');

// Where focus goes when the dialog closes: back to the button it was opened with, or to the picker
// if that was the list, which is gone by then. A brand that was added is chosen in the picker.
let returnTo: 'picker' | 'button' = 'picker';
const startCreating = (name: string, openedWith: typeof returnTo) => {
  typedName.value = name;
  returnTo = openedWith;
  creating.value = true;
};
const choose = (brand: BrandOption) => {
  brandId.value = brand.id;
  returnTo = 'picker';
};
const giveFocusBack = () =>
  root.value?.querySelector<HTMLElement>(returnTo === 'button' ? '[data-add]' : 'button')?.focus();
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
      :add-label="$t('catalogue.brandAdd')"
      :error="error"
      required
      @create="name => startCreating(name, 'picker')"
      @add="startCreating('', 'button')"
    />
    <CatalogueBrandCreate
      v-model:open="creating"
      :typed-name="typedName"
      @created="choose"
      @closed="giveFocusBack"
    />
  </div>
</template>
