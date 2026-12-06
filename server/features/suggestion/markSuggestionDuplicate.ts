import type { MarkDuplicateRequest } from '../../../shared/types/suggestion.ts';
import type { Database } from '../../db/client.ts';
import { constraintViolation } from '../../db/errors.ts';
import { resolveSuggestion, type ResolveResult } from './resolveSuggestion.ts';

// "Juba olemas": the suggestion turned out to be a coffee or model the catalogue already has.

// The record a duplicate points at, when it doesn't exist (or was deleted meanwhile).
const targetForeignKeys = new Set([
  'suggestion_resulting_coffee_bean_id_coffee_bean_id_fk',
  'suggestion_resulting_machine_model_id_machine_model_id_fk',
]);

export type MarkDuplicateResult = ResolveResult | { kind: 'unknownTarget' };

// The foreign key decides whether the target exists, so no check made beforehand can go stale.
// The violation rolls back the transaction, which held only this review.
export const markSuggestionDuplicate = async (db: Database, id: number, target: MarkDuplicateRequest): Promise<MarkDuplicateResult> => {
  try {
    return await db.transaction(tx => resolveSuggestion(tx, id, { status: 'DUPLICATE', ...target }));
  } catch (error) {
    const violation = constraintViolation(error);
    if (violation?.kind === 'foreignKey' && targetForeignKeys.has(violation.constraint)) {
      return { kind: 'unknownTarget' };
    }
    throw error;
  }
};
