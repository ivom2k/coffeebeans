import type { ComputedRef } from 'vue';

// Locale-aware formatting for templates. It uses the locale's BCP 47 language (et-EE),
// not its route code, so Russian later gets its own separators and country names.
export const useFormatters = () => {
  const { t, localeProperties } = useI18n();
  const language: ComputedRef<string> = computed(() => localeProperties.value.language ?? 'et-EE');
  const regionNames: ComputedRef<Intl.DisplayNames> = computed(() =>
    new Intl.DisplayNames([language.value], { type: 'region' }));
  const countryName = (code: string) => regionNames.value.of(code) ?? code;

  return {
    formatScore: (mean: number) => formatScore(mean, language.value),
    formatPackageSize: (sizeG: number) => formatPackageSize(sizeG, language.value),
    countryName,
    // A coffee's origin: a UN region from the locale file, since Chromium's Intl data names only
    // 419 of them and would show the rest as digits, or a country from Intl.
    originName: (code: string) => (isRegionCode(code) ? t(`region.${code}`) : countryName(code)),
    // "31.10.2026" in Estonian.
    formatDate: (iso: string) =>
      new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso)),
    // "14.10.2026, 09:12" in Estonian, in the browser's time zone.
    formatDateTime: (iso: string) => new Intl.DateTimeFormat(language.value, {
      day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso)),
  };
};
