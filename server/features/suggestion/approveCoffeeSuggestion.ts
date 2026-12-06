import type { CoffeeEditorInput } from '../../../shared/types/catalogue.ts';
import type { Database } from '../../db/client.ts';
import { commitWhen } from '../../db/transaction.ts';
import { createCoffee, type SaveCoffeeResult } from '../catalogue/saveCoffee.ts';
import { lockPendingSuggestion, resolveSuggestion, type ReviewRefusal } from './resolveSuggestion.ts';

// "Lisa kataloogi" for a coffee: the pre-filled coffee form's save creates the coffee and resolves
// the suggestion in one transaction (decisions log §6). Until the coffee is public, its author
// still sees the suggestion as waiting.

export type ApproveCoffeeResult
  = | { kind: 'approved'; coffeeId: number; imagePath: string | null }
    | ReviewRefusal
    | Exclude<SaveCoffeeResult, { kind: 'saved' }>;

// The suggestion is locked before the coffee is created, so the same form saved twice creates
// one coffee and gets alreadyReviewed the second time. commitWhen keeps the coffee only together
// with the outcome. The admin's input went through the same coffeeInputSchema as any other
// coffee, whatever the user's text was.
export const approveCoffeeSuggestion = (db: Database, id: number, input: CoffeeEditorInput): Promise<ApproveCoffeeResult> =>
  commitWhen(db, result => result.kind === 'approved', async (tx): Promise<ApproveCoffeeResult> => {
    const locked = await lockPendingSuggestion(tx, id, type => type === 'COFFEE_BEAN');
    if (locked.kind !== 'locked') {
      return locked;
    }
    const saved = await createCoffee(tx, input);
    if (saved.kind !== 'saved') {
      return saved;
    }
    const resolved = await resolveSuggestion(tx, id, { status: 'APPROVED', coffeeBeanId: saved.id });
    return resolved.kind === 'resolved' ? { kind: 'approved', coffeeId: saved.id, imagePath: resolved.imagePath } : resolved;
  });
