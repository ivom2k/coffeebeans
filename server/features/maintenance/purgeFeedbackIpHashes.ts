import { and, isNotNull, lt, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { feedback } from '../../db/schema/index.ts';

// Clears the address hash on feedback older than the retention period and keeps the message
// (decisions log §5). Returns how many hashes were cleared. The hash counts one sender's messages
// over a day, so a month-old one serves nothing.
export const purgeFeedbackIpHashes = async (db: Database, retentionDays: number): Promise<number> => {
  const cleared = await db.update(feedback)
    .set({ ipHmac: null })
    .where(and(
      isNotNull(feedback.ipHmac),
      lt(feedback.createdAt, sql`now() - make_interval(days => ${retentionDays})`),
    ));
  return cleared.rowCount ?? 0;
};
