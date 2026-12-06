import { eq, sql } from 'drizzle-orm';
import type { SuggestionReviewReason, SuggestionType } from '../../../shared/types/suggestion.ts';
import { reviewReasonsFor } from '../../../shared/utils/suggestion.ts';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';

// The one place a suggestion leaves PENDING (decisions log §6). It takes the caller's
// transaction, so an outcome commits together with whatever the caller created for it, or not at
// all. A reviewed suggestion is final in the app.

export type ReviewRefusal = { kind: 'notFound' } | { kind: 'alreadyReviewed' } | { kind: 'wrongType' };

export type ReviewOutcome
  = | { status: 'APPROVED' | 'DUPLICATE'; coffeeBeanId: number }
    | { status: 'APPROVED' | 'DUPLICATE'; machineModelId: number }
    | { status: 'REJECTED'; reason: SuggestionReviewReason; note: string | null };

type Locked = { kind: 'locked'; imagePath: string | null };

// Locks the row until the caller's transaction ends, so a second review of the same suggestion
// waits for this one and then finds it reviewed. `fits` says whether the outcome suits its type.
export const lockPendingSuggestion = async (
  tx: Database,
  id: number,
  fits: (type: SuggestionType) => boolean,
): Promise<Locked | ReviewRefusal> => {
  const [row] = await tx
    .select({ type: suggestion.suggestionType, status: suggestion.status, imagePath: suggestion.imagePath })
    .from(suggestion)
    .where(eq(suggestion.id, id))
    .for('update');
  if (!row) {
    return { kind: 'notFound' };
  }
  if (row.status !== 'PENDING') {
    return { kind: 'alreadyReviewed' };
  }
  return fits(row.type) ? { kind: 'locked', imagePath: row.imagePath } : { kind: 'wrongType' };
};

// A coffee for a coffee suggestion, a model for a machine one, and only the reasons that suit it.
const fitsOutcome = (outcome: ReviewOutcome) => (type: SuggestionType): boolean => {
  if ('coffeeBeanId' in outcome) {
    return type === 'COFFEE_BEAN';
  }
  if ('machineModelId' in outcome) {
    return type === 'MACHINE_MODEL';
  }
  return reviewReasonsFor(type).includes(outcome.reason);
};

// Every column an outcome decides, so none keeps a value from before.
const outcomeColumns = (outcome: ReviewOutcome) => ({
  status: outcome.status,
  resultingCoffeeBeanId: 'coffeeBeanId' in outcome ? outcome.coffeeBeanId : null,
  resultingMachineModelId: 'machineModelId' in outcome ? outcome.machineModelId : null,
  reviewReason: outcome.status === 'REJECTED' ? outcome.reason : null,
  reviewNote: outcome.status === 'REJECTED' ? outcome.note : null,
});

export type ResolveResult = { kind: 'resolved'; imagePath: string | null } | ReviewRefusal;

// Returns the photo the row named: the caller removes the file once the transaction has
// committed, since a rolled-back review still needs it. The row names none afterwards
// (suggestion_image_chk refuses a photo on a reviewed suggestion). A new outcome is unseen, so the
// author's marker appears.
export const resolveSuggestion = async (tx: Database, id: number, outcome: ReviewOutcome): Promise<ResolveResult> => {
  const locked = await lockPendingSuggestion(tx, id, fitsOutcome(outcome));
  if (locked.kind !== 'locked') {
    return locked;
  }
  await tx.update(suggestion)
    .set({ ...outcomeColumns(outcome), reviewedAt: sql`now()`, resultSeenAt: null, imagePath: null })
    .where(eq(suggestion.id, id));
  return { kind: 'resolved', imagePath: locked.imagePath };
};
