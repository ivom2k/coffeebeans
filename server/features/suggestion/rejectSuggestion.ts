import type { RejectSuggestionRequest } from '../../../shared/types/suggestion.ts';
import type { Database } from '../../db/client.ts';
import { resolveSuggestion, type ResolveResult } from './resolveSuggestion.ts';

// "Ei lisa", with a reason and an optional note, both shown to the author.
export const rejectSuggestion = (db: Database, id: number, input: RejectSuggestionRequest): Promise<ResolveResult> =>
  db.transaction(tx => resolveSuggestion(tx, id, { status: 'REJECTED', reason: input.reason, note: input.note }));
