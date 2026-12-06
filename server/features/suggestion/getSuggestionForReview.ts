import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import type { MachineModelRef } from '../../../shared/types/machine.ts';
import type {
  CoffeeSuggestionDetails, MachineSuggestionDetails, SimilarCoffee, SuggestionForReview,
} from '../../../shared/types/suggestion.ts';
import type { Database } from '../../db/client.ts';
import { brand, coffeeBean, machineManufacturer, machineModel, suggestion } from '../../db/schema/index.ts';
import { machineModelRefColumns } from '../machine/machineModelRef.ts';
import { queueRowColumns, toQueuedSuggestion } from './listPendingSuggestions.ts';

// One waiting suggestion for the admin, with "Sarnased kataloogis": what the catalogue already
// holds that looks like it. That search reads drafts, which only the admin may see, so only admin
// handlers import this file.

const similarLimit = 5;

// How alike two names must be to be listed, from 0 to 1. Lower than the public search's 0.6: a
// brand's other coffees are worth seeing too, since the suggestion may be one of them under
// another name ("röstla jõuluöö" against "Röstla Talveöö 2026").
const similarityFloor = 0.4;

// "%C3%B5" is "õ"; a malformed escape stays as typed.
const decodedOrAsIs = (part: string): string => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

// Shops put the product's name in the last part of the path, so a link alone still finds
// something: ".../tooted/paulig-presidentti-kohvioad-1kg" becomes "paulig presidentti kohvioad
// 1kg". A part without letters is an id, not a name. Nothing is ever fetched.
export const linkWords = (url: string | null): string | null => {
  const path = url === null ? null : URL.parse(url)?.pathname ?? null;
  const part = path?.split('/').findLast(segment => /\p{L}/u.test(segment)) ?? '';
  const words = decodedOrAsIs(part).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return words === '' ? null : words;
};

// What to look for: the name the user typed, or else the words in their link. A photo alone has
// nothing to search with.
export const coffeeNeedle = (details: CoffeeSuggestionDetails): string | null => details.name ?? linkWords(details.url);

export const machineNeedle = (details: MachineSuggestionDetails): string | null =>
  `${details.manufacturer} ${details.model}`.trim() || null;

// Either way round: the needle inside a catalogue name (a short "presidentti"), or a catalogue
// name inside the needle (a link's words, or a name with extra words). Accents folded, as in the
// public search, so "rostla" finds Röstla.
const likeness = (needle: string, name: SQL) => {
  const folded = sql`unaccent(${needle})`;
  const target = sql`unaccent(${name})`;
  return sql<number>`GREATEST(word_similarity(${folded}, ${target}), word_similarity(${target}, ${folded}))`;
};

const findSimilarCoffees = async (db: Database, needle: string): Promise<SimilarCoffee[]> => {
  const score = likeness(needle, sql`${brand.name} || ' ' || ${coffeeBean.name}`);
  return db
    .select({ id: coffeeBean.id, brandName: brand.name, name: coffeeBean.name, status: coffeeBean.status })
    .from(coffeeBean)
    .innerJoin(brand, eq(brand.id, coffeeBean.brandId))
    .where(sql`${score} >= ${similarityFloor}`)
    .orderBy(sql`${score} DESC`, asc(brand.name), asc(coffeeBean.name))
    .limit(similarLimit);
};

const findSimilarMachines = async (db: Database, needle: string): Promise<MachineModelRef[]> => {
  const score = likeness(needle, sql`${machineManufacturer.name} || ' ' || ${machineModel.name}`);
  return db
    .select(machineModelRefColumns)
    .from(machineModel)
    .innerJoin(machineManufacturer, eq(machineManufacturer.id, machineModel.manufacturerId))
    .where(sql`${score} >= ${similarityFloor}`)
    .orderBy(sql`${score} DESC`, asc(machineManufacturer.name), asc(machineModel.name))
    .limit(similarLimit);
};

const isPending = (id: number) => and(eq(suggestion.id, id), eq(suggestion.status, 'PENDING'));

// Null for a suggestion that doesn't exist or was already reviewed: the queue shows only those
// still waiting.
export const getSuggestionForReview = async (db: Database, id: number): Promise<SuggestionForReview | null> => {
  const [row] = await db.select(queueRowColumns).from(suggestion).where(isPending(id));
  if (!row) {
    return null;
  }
  const queued = toQueuedSuggestion(row);
  if (queued.type === 'COFFEE_BEAN') {
    const needle = coffeeNeedle(queued.details);
    return { ...queued, similar: needle === null ? [] : await findSimilarCoffees(db, needle) };
  }
  const needle = machineNeedle(queued.details);
  return { ...queued, similar: needle === null ? [] : await findSimilarMachines(db, needle) };
};

// The photo route's one way to a file: the path the row names, only while the suggestion waits.
// Nothing from the request but the id reaches it.
export const findPendingPhotoPath = async (db: Database, id: number): Promise<string | null> => {
  const [row] = await db.select({ imagePath: suggestion.imagePath }).from(suggestion).where(isPending(id));
  return row?.imagePath ?? null;
};
