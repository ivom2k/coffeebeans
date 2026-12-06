import { TransactionRollbackError } from 'drizzle-orm';
import type { Database } from './client.ts';

// A transaction whose result decides whether its writes stay: when `keep` refuses the result,
// everything the body wrote is rolled back and the result is still returned, so the caller reads
// a refusal like any other answer. For a save that writes several rows and must keep all or none
// of them: the queue's approvals use it so that a refusal coming after a write, should one ever be
// added, can't leave a coffee or a manufacturer without its outcome. Inside a caller's
// transaction it is a savepoint, rolled back on its own.
export const commitWhen = async <T>(
  db: Database,
  keep: (result: T) => boolean,
  body: (tx: Database) => Promise<T>,
): Promise<T> => {
  // A property rather than a variable: TypeScript doesn't follow an assignment made inside the
  // callback, and would take a plain `let` to be still null in the catch.
  const held: { refused: { result: T } | null } = { refused: null };
  try {
    return await db.transaction(async (tx) => {
      const result = await body(tx);
      if (!keep(result)) {
        held.refused = { result };
        tx.rollback();
      }
      return result;
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError && held.refused !== null) {
      return held.refused.result;
    }
    throw error;
  }
};
