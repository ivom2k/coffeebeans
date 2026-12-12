import { countryCodes } from './countries.ts';

// UN M49 regions that coffee is grown in, for bags that name a region instead of a country
// ("Ladina-Ameerika, Aafrika"). Their names live in the locale files under `region`, not in
// Intl.DisplayNames: Chromium's copy of its data names only 419. Only coffee-growing regions, to
// keep the picker short; adding one needs no migration, since the database accepts any three digits.
export const regionCodes = [
  '002', // Africa
  '005', // South America
  '009', // Oceania
  '011', // Western Africa
  '013', // Central America
  '014', // Eastern Africa
  '017', // Middle Africa
  '019', // Americas
  '029', // Caribbean
  '034', // Southern Asia
  '035', // South-eastern Asia
  '054', // Melanesia
  '142', // Asia
  '202', // Sub-Saharan Africa
  '419', // Latin America and the Caribbean
] as const;

export type RegionCode = (typeof regionCodes)[number];

export const isRegionCode = (code: string): code is RegionCode => (regionCodes as readonly string[]).includes(code);

// What a coffee's origin may be: a region or a country.
export const originCodes = [...regionCodes, ...countryCodes] as const;

export type OriginCode = (typeof originCodes)[number];
