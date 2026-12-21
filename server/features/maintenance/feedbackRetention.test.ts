import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { FeedbackStatus } from '../../../shared/types/feedback.ts';
import type { Database } from '../../db/client.ts';
import { feedback } from '../../db/schema/index.ts';
import { closeTestDb, createUser, required, withRollback } from '../../db/tests/helpers.ts';
import { deleteOldFeedback } from './deleteOldFeedback.ts';
import { purgeFeedbackIpHashes } from './purgeFeedbackIpHashes.ts';

type Age = { months?: number; days?: number; hours?: number };

type Sent = { age: Age; ipHmac?: string | null; status?: FeedbackStatus; userId?: number | null };

const hash = (letter: string) => letter.repeat(64);

const sendEarlier = async (tx: Database, { age, ipHmac = null, status = 'NEW', userId = null }: Sent) => {
  const { months = 0, days = 0, hours = 0 } = age;
  const [row] = await tx.insert(feedback).values({
    message: 'Pakil oli vale röstiaste',
    ipHmac,
    status,
    userId,
    createdAt: sql`now() - make_interval(months => ${months}, days => ${days}, hours => ${hours})`,
  }).returning({ id: feedback.id });
  return required(row).id;
};

const rowOf = async (tx: Database, id: number) =>
  (await tx.select({ message: feedback.message, ipHmac: feedback.ipHmac }).from(feedback).where(eq(feedback.id, id)))[0];

afterAll(closeTestDb);

describe('purgeFeedbackIpHashes', () => {
  it('Should_ClearTheHashAndKeepTheMessage_When_ItIsOlderThanTheRetention', () => withRollback(async (tx) => {
    // Arrange: an hour past 30 days.
    const id = await sendEarlier(tx, { age: { days: 30, hours: 1 }, ipHmac: hash('a') });

    // Act
    const cleared = await purgeFeedbackIpHashes(tx, 30);

    // Assert
    expect(cleared).toBe(1);
    expect(await rowOf(tx, id)).toEqual({ message: 'Pakil oli vale röstiaste', ipHmac: null });
  }));

  it('Should_KeepTheHash_When_ItIsYoungerThanTheRetention', () => withRollback(async (tx) => {
    // Arrange: an hour short of 30 days. The daily cap still counts by it for a day.
    const id = await sendEarlier(tx, { age: { days: 30, hours: -1 }, ipHmac: hash('b') });

    // Act
    const cleared = await purgeFeedbackIpHashes(tx, 30);

    // Assert
    expect(cleared).toBe(0);
    expect((await rowOf(tx, id))?.ipHmac).toBe(hash('b'));
  }));

  it('Should_LeaveTheRowUntouched_When_ASignedInUserSentIt', () => withRollback(async (tx) => {
    // Arrange: a signed-in sender's message has an account and no hash.
    const user = await createUser(tx);
    await sendEarlier(tx, { age: { days: 40 }, userId: user.id });

    // Act
    const cleared = await purgeFeedbackIpHashes(tx, 30);

    // Assert: not even rewritten to the NULL it already holds.
    expect(cleared).toBe(0);
  }));
});

describe('deleteOldFeedback', () => {
  it('Should_DeleteTheMessage_When_ItIsOlderThanTheRetentionWhateverItsStatus', () => withRollback(async (tx) => {
    // Arrange: an hour past 12 months, in each status; the admin never marking one keeps it no longer.
    const ids = [
      await sendEarlier(tx, { age: { months: 12, hours: 1 }, status: 'NEW' }),
      await sendEarlier(tx, { age: { months: 12, hours: 1 }, status: 'READ' }),
      await sendEarlier(tx, { age: { months: 13 }, status: 'DONE', ipHmac: hash('c') }),
    ];

    // Act
    const deleted = await deleteOldFeedback(tx, 12);

    // Assert
    expect(deleted).toBe(3);
    expect(await tx.$count(feedback, inArray(feedback.id, ids))).toBe(0);
  }));

  it('Should_KeepTheMessage_When_ItIsYoungerThanTheRetention', () => withRollback(async (tx) => {
    // Arrange: an hour short of 12 months, still unread.
    const id = await sendEarlier(tx, { age: { months: 12, hours: -1 }, status: 'NEW' });

    // Act
    const deleted = await deleteOldFeedback(tx, 12);

    // Assert
    expect(deleted).toBe(0);
    expect(await rowOf(tx, id)).toBeDefined();
  }));
});
