<script setup lang="ts">
import type { Ref } from 'vue';
import type { BrandOption } from '#shared/types/catalogue';

// "Lisa uus bränd" from the coffee form's brand picker. Brands are created here only; a rename is done
// by hand in the database, since brands have no slug redirects.
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{ typedName: string }>();
const emit = defineEmits<{ created: [brand: BrandOption]; closed: [] }>();
useCloseOnNavigation(open);

const { t } = useI18n();
const toast = useToast();
const { create } = useCatalogueBrandActions();
const countries = useCountryOptions();
const form = useTemplateRef('form');

const name: Ref<string> = shallowRef('');
const slug: Ref<string> = shallowRef('');
const slugEditedByHand: Ref<boolean> = shallowRef(false);
const countryCode: Ref<string | undefined> = shallowRef(undefined);
const saving: Ref<boolean> = shallowRef(false);
const taken: Ref<'nameTaken' | 'slugTaken' | null> = shallowRef(null);
const failed: Ref<boolean> = shallowRef(false);

const fields = ['name', 'slug'] as const;
type Field = (typeof fields)[number];

const { shown, check, refuse, reset } = useFormProblems<Field>({
  problems: () => {
    const isProblem = { name: name.value.trim() === '', slug: !slugPattern.test(slug.value) };
    return fields.filter(field => isProblem[field]);
  },
  fieldOf: field => form.value?.querySelector<HTMLElement>(`[name="${field}"]`),
});

const errorOf = (field: Field, takenReason: 'nameTaken' | 'slugTaken', message: string) => {
  if (taken.value === takenReason) {
    return t(`catalogue.newBrand.${takenReason}`);
  }
  return shown.value.includes(field) ? message : undefined;
};
const errors = computed(() => ({
  name: errorOf('name', 'nameTaken', t('catalogue.nameMissing')),
  slug: errorOf('slug', 'slugTaken', t('catalogue.slugInvalid')),
}));

const slugFor = (current: string) => suggestedSlug({
  brandSlug: null, name: name.value, current, editedByHand: slugEditedByHand.value, maxLength: maxSlugLength.brand,
});
// Each opening is a brand of its own, starting from what was typed into the picker's search, if
// it was opened from there.
let opening = 0;
watch(open, (isOpen) => {
  if (isOpen) {
    opening += 1;
    name.value = props.typedName.trim().slice(0, 100);
    slugEditedByHand.value = false;
    slug.value = slugFor('');
    countryCode.value = undefined;
    taken.value = null;
    failed.value = false;
    reset();
  }
});
watch(name, () => {
  slug.value = slugFor(slug.value);
});
// A taken name or address belongs to the values that caused it.
watch([name, slug], () => {
  taken.value = null;
});

const editSlug = (value: string | number) => {
  slug.value = String(value);
  slugEditedByHand.value = slug.value !== '';
};

const submit = async () => {
  failed.value = false;
  if (!await check()) {
    return;
  }
  const sentIn = opening;
  saving.value = true;
  try {
    const brand = await create({ name: toSingleLine(name.value), slug: slug.value, countryCode: countryCode.value ?? null });
    // Closed and opened again for another brand meanwhile: this one is only on the list.
    if (opening === sentIn) {
      emit('created', brand);
      open.value = false;
    }
  } catch (error) {
    const reason = failureReasonOf(error);
    if (!open.value || opening !== sentIn) {
      // The dialog it was sent from is gone, and its own message with it.
      toast.add({ title: t('catalogue.newBrand.failed'), color: 'error', icon: 'i-lucide-circle-alert' });
    } else if (reason === 'nameTaken' || reason === 'slugTaken') {
      taken.value = reason;
      await refuse(reason === 'nameTaken' ? 'name' : 'slug');
    } else {
      failed.value = true;
    }
  } finally {
    saving.value = false;
  }
};

// Focus starts on the name, not on the close button before it.
const focusName = (event: Event) => {
  const field = form.value?.querySelector<HTMLElement>('[name="name"]');
  if (field) {
    event.preventDefault();
    field.focus();
  }
};
const onClosed = (event: Event) => {
  event.preventDefault();
  emit('closed');
};
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('catalogue.newBrand.title')"
    :content="{ onOpenAutoFocus: focusName, onCloseAutoFocus: onClosed }"
    :close="{ size: 'xl', class: 'size-11 justify-center' }"
  >
    <template #body>
      <form
        ref="form"
        class="flex flex-col gap-4"
        novalidate
        @submit.prevent="submit"
      >
        <UFormField
          :label="$t('catalogue.newBrand.name')"
          name="name"
          :error="errors.name"
          required
        >
          <UInput
            v-model="name"
            maxlength="100"
            required
            v-bind="nameInput"
            enterkeyhint="send"
            size="xl"
            class="w-full"
            :ui="{ base: 'min-h-11' }"
          />
        </UFormField>
        <UFormField
          :label="$t('catalogue.newBrand.slug')"
          name="slug"
          :error="errors.slug"
          required
        >
          <UInput
            :model-value="slug"
            :maxlength="maxSlugLength.brand"
            required
            v-bind="codeInput"
            enterkeyhint="send"
            size="xl"
            class="w-full"
            :ui="{ base: 'min-h-11' }"
            @update:model-value="editSlug"
          />
        </UFormField>
        <SitePicker
          v-model="countryCode"
          :label="$t('catalogue.newBrand.country')"
          :hint="$t('common.optional')"
          :items="countries"
          :placeholder="$t('catalogue.newBrand.countryPlaceholder')"
          :search-placeholder="$t('catalogue.newBrand.countrySearch')"
        />
        <p
          v-if="failed"
          role="alert"
          class="text-sm text-error"
        >
          {{ $t('catalogue.newBrand.failed') }}
        </p>
        <SiteSubmitButton
          :label="$t('catalogue.newBrand.save')"
          :sending="saving"
          class="h-12 text-base"
        />
      </form>
    </template>
  </UModal>
</template>
