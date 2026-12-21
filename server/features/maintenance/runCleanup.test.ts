import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../../db/client.ts';
import { feedback } from '../../db/schema/index.ts';
import { closeTestDb, withRollback } from '../../db/tests/helpers.ts';
import { newPhotoPath } from '../suggestion/suggestionPhotoFiles.ts';
import { runCleanup, type CleanupLog } from './runCleanup.ts';

const storedHash = 'e'.repeat(64);
const storedMessage = 'Minu e-post on mari@example.com';

let privateDir: string;
beforeEach(async () => {
  privateDir = await mkdtemp(join(tmpdir(), 'kohvioad-cleanup-'));
});
afterEach(async () => {
  await rm(privateDir, { recursive: true, force: true });
});
afterAll(closeTestDb);

// What the run logged, by level.
const recordingLog = () => {
  const lines = { log: [] as string[], error: [] as string[] };
  const log: CleanupLog = {
    log: (line: string) => lines.log.push(line),
    error: (line: string) => lines.error.push(line),
  };
  return { lines, log };
};

// A message past 12 months, and one past 30 days that still has its hash.
const sendOldFeedback = (tx: Database) => tx.insert(feedback).values([
  { message: storedMessage, createdAt: sql`now() - interval '13 months'` },
  { message: storedMessage, ipHmac: storedHash, createdAt: sql`now() - interval '31 days'` },
]);

const putOrphanPhoto = async () => {
  const name = newPhotoPath().replace('suggestion/', '');
  await mkdir(join(privateDir, 'suggestion'), { recursive: true });
  const file = join(privateDir, 'suggestion', name);
  await writeFile(file, 'a photo');
  const writtenAt = new Date(Date.now() - 2 * 60 * 60_000);
  await utimes(file, writtenAt, writtenAt);
  return name;
};

describe('runCleanup', () => {
  it('Should_LogOneLineOfCountsOnly_When_EveryJobSucceeds', () => withRollback(async (tx) => {
    // Arrange
    await sendOldFeedback(tx);
    const photo = await putOrphanPhoto();
    const { lines, log } = recordingLog();

    // Act
    await runCleanup(tx, privateDir, log);

    // Assert: counts, and nothing of what was stored.
    expect(lines).toEqual({
      log: ['cleanup: 1 old message deleted, 1 feedback hash cleared, 1 photo removed, 0 unknown files, 0 photos missing'],
      error: [],
    });
    expect(await readdir(join(privateDir, 'suggestion'))).not.toContain(photo);
  }));

  it('Should_RunTheOtherJobsAndLogTheMessageOnly_When_OneJobFails', () => withRollback(async (tx) => {
    // Arrange: a file where the photo folder should be, so the sweep fails.
    await sendOldFeedback(tx);
    await writeFile(join(privateDir, 'suggestion'), 'not a folder');
    const { lines, log } = recordingLog();

    // Act
    const report = await runCleanup(tx, privateDir, log);

    // Assert: the feedback jobs ran, and the failure is its message, with no stack.
    expect(report.oldMessagesDeleted).toEqual({ ok: true, value: 1 });
    expect(report.hashesCleared).toEqual({ ok: true, value: 1 });
    expect(lines).toEqual({
      log: ['cleanup: 1 old message deleted, 1 feedback hash cleared, photo sweep failed'],
      error: ['cleanup: photo sweep failed: The suggestion photo folder is not a directory.'],
    });
  }));

  it('Should_RunTheJobsAfterIt_When_TheFirstJobFails', () => withRollback(async (tx) => {
    // Arrange: the database refuses the first job's DELETE.
    await sendOldFeedback(tx);
    await putOrphanPhoto();
    const failingDelete = new Proxy(tx, {
      get: (target, property) => (property === 'delete'
        ? () => {
            throw new Error('connection lost');
          }
        : Reflect.get(target, property)),
    });
    const { lines, log } = recordingLog();

    // Act
    await runCleanup(failingDelete, privateDir, log);

    // Assert
    expect(lines).toEqual({
      log: ['cleanup: deleting old messages failed, 1 feedback hash cleared, 1 photo removed, 0 unknown files, 0 photos missing'],
      error: ['cleanup: deleting old messages failed: connection lost'],
    });
  }));

  it('Should_LogEachCountInTheRightNumber_When_ManyOrNoneWereFound', () => withRollback(async (tx) => {
    // Arrange
    await tx.insert(feedback).values([
      { message: storedMessage, createdAt: sql`now() - interval '13 months'` },
      { message: storedMessage, createdAt: sql`now() - interval '14 months'` },
    ]);
    const { lines, log } = recordingLog();

    // Act
    await runCleanup(tx, privateDir, log);

    // Assert
    expect(lines.log).toEqual(['cleanup: 2 old messages deleted, 0 feedback hashes cleared, 0 photos removed, 0 unknown files, 0 photos missing']);
  }));
});
