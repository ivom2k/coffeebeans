import { asc, eq, sql } from 'drizzle-orm';
import type { QueuedSuggestion } from '../../../shared/types/suggestion.ts';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';
import { readStoredCoffeeDetails, readStoredMachineDetails } from './suggestionInput.ts';

// The admin queue, oldest first, so nothing waits behind newer ones. Only admin handlers import
// this: it returns other users' text.

// A sitting's worth. The site takes 2000 waiting suggestions at most, so a longer queue shows its
// oldest 200 and the rest move up as they are reviewed.
export const maxQueuedSuggestions = 200;

export type QueueRow = {
  id: number;
  suggestionType: 'COFFEE_BEAN' | 'MACHINE_MODEL';
  details: unknown;
  hasPhoto: boolean;
  createdAt: Date;
};

// Whether there is a photo, never its path: the photo route reads the path from the row itself.
export const queueRowColumns = {
  id: suggestion.id,
  suggestionType: suggestion.suggestionType,
  details: suggestion.details,
  hasPhoto: sql<boolean>`${suggestion.imagePath} IS NOT NULL`,
  createdAt: suggestion.createdAt,
};

// Through the lenient readers, so a row edited by hand shows with blanks instead of failing the
// queue, and a link that isn't http(s) arrives as null.
export const toQueuedSuggestion = (row: QueueRow): QueuedSuggestion => {
  const base = { id: row.id, createdAt: row.createdAt.toISOString(), hasPhoto: row.hasPhoto };
  return row.suggestionType === 'COFFEE_BEAN'
    ? { ...base, type: 'COFFEE_BEAN', details: readStoredCoffeeDetails(row.details) }
    : { ...base, type: 'MACHINE_MODEL', details: readStoredMachineDetails(row.details) };
};

// Reads suggestion_pending_idx.
export const listPendingSuggestions = async (db: Database): Promise<QueuedSuggestion[]> => {
  const rows = await db
    .select(queueRowColumns)
    .from(suggestion)
    .where(eq(suggestion.status, 'PENDING'))
    .orderBy(asc(suggestion.createdAt), asc(suggestion.id))
    .limit(maxQueuedSuggestions);
  return rows.map(toQueuedSuggestion);
};
