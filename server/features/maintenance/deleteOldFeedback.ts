import { lt, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { feedback } from '../../db/schema/index.ts';

// Deletes feedback sent longer ago than the retention period, whatever its status (decisions log
// §5): people type names and email addresses into the widget, and a message the admin never
// marked is kept no longer than one that was handled. Returns how many were deleted.
export const deleteOldFeedback = async (db: Database, retentionMonths: number): Promise<number> => {
  const deleted = await db.delete(feedback)
    .where(lt(feedback.createdAt, sql`now() - make_interval(months => ${retentionMonths})`));
  return deleted.rowCount ?? 0;
};
