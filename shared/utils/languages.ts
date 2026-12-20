export interface PlannedLanguage {
  code: string;
  name: string;
  soon: string;
}

// Languages the header announces before their translation exists (decisions log §9). They stay out
// of `i18n.locales` in nuxt.config.ts, which would put untranslated pages live under /ru/ and /en/.
// The words are in the language itself, for readers who may not know Estonian, so they belong to
// no locale file. Delete an entry when its locale file arrives; a test fails until then.
export const plannedLanguages: readonly PlannedLanguage[] = [
  { code: 'ru', name: 'Русский', soon: 'скоро' },
  { code: 'en', name: 'English', soon: 'coming soon' },
];
