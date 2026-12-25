import { coffeeStatuses, type CoffeeStatus } from '../types/catalogue.ts';
import { packageGtinStatuses, type PackageGtinStatus } from './gtin.ts';
import { slugPattern } from './slug.ts';

// The coffee form's rules, shared by the form and the server's validation, so what the form
// shows is what the API enforces.

export type SpeciesShare = { total: number; allQuantified: boolean; valid: boolean };

// Percentages must add up to 100 only when every species has one (decisions log §4): "Arabica &
// Robusta" with no numbers is a valid declaration.
export const speciesShare = (rows: readonly { percentage: number | null }[]): SpeciesShare => {
  const total = rows.reduce((sum, row) => sum + (row.percentage ?? 0), 0);
  const allQuantified = rows.length > 0 && rows.every(row => row.percentage !== null);
  return { total, allQuantified, valid: !allQuantified || total === 100 };
};

// Where a coffee may move from its saved status (null: not saved yet). Once public it never goes
// back to draft: a draft has no page, so its URL and its old-slug redirects would answer 404.
// Archiving is how a coffee leaves the lists.
export const allowedStatuses = (saved: CoffeeStatus | null): readonly CoffeeStatus[] =>
  saved === null || saved === 'DRAFT' ? coffeeStatuses : coffeeStatuses.filter(status => status !== 'DRAFT');

// The largest bag the catalogue takes, in grams, and the most bags one coffee has.
export const maxPackageSizeG = 100_000;
export const maxPackages = 20;

// A whole number as typed, or null for an empty field or anything else.
export const wholeNumber = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

const isWholeNumberUpTo = (max: number, text: string): boolean => {
  const value = wholeNumber(text);
  return value !== null && value >= 1 && value <= max;
};

// Blank is allowed: a barcode or a percentage may not be on the bag.
export const isGtinProblem = (status: PackageGtinStatus): boolean => status !== 'EMPTY' && status !== 'OK';

// The coffee form as typed, as far as something in it can keep it from being saved. A row's key
// tells its fields from the other rows'.
export type CoffeeFormDraft = {
  brandId: number | undefined;
  name: string;
  slug: string;
  species: readonly { key: number; percentage: string }[];
  packages: readonly { key: number; sizeG: string; gtin: string }[];
};
export type CoffeeFormField = 'brand' | 'name' | 'slug' | 'speciesTotal'
  | `percentage-${number}` | `size-${number}` | `gtin-${number}`;

// The fields that still keep the coffee from being saved, in the order they stand on the form.
// The server checks the same again (coffeeInputSchema).
export const coffeeProblems = (draft: CoffeeFormDraft): readonly CoffeeFormField[] => {
  const statuses = packageGtinStatuses(draft.packages.map(row => row.gtin));
  const share = speciesShare(draft.species.map(row => ({ percentage: wholeNumber(row.percentage) })));
  const fields: readonly (readonly [CoffeeFormField, boolean])[] = [
    ['brand', draft.brandId === undefined],
    ['name', draft.name.trim() === ''],
    ['slug', !slugPattern.test(draft.slug)],
    ...draft.species.map(row =>
      [`percentage-${row.key}`, row.percentage.trim() !== '' && !isWholeNumberUpTo(100, row.percentage)] as const),
    ['speciesTotal', !share.valid],
    ...draft.packages.flatMap((row, index) => [
      [`size-${row.key}`, !isWholeNumberUpTo(maxPackageSizeG, row.sizeG)] as const,
      [`gtin-${row.key}`, isGtinProblem(statuses[index] ?? 'EMPTY')] as const,
    ]),
  ];
  return fields.filter(([, isProblem]) => isProblem).map(([field]) => field);
};
