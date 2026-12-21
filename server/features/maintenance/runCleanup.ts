import { feedbackHashRetentionDays, feedbackRetentionMonths } from '../../../shared/utils/feedback.ts';
import type { Database } from '../../db/client.ts';
import { deleteOldFeedback } from './deleteOldFeedback.ts';
import { purgeFeedbackIpHashes } from './purgeFeedbackIpHashes.ts';
import { sweepSuggestionPhotos, type SweepReport } from './sweepSuggestionPhotos.ts';

// The nightly cleanup (decisions log §5), run by server/tasks/cleanup.ts. Each job runs whether or
// not the one before it failed, and every run logs one line of counts, which the runbook tells how
// to read (deploy/README.md, Nightly cleanup). Each rule goes by age, so a night that is missed is
// caught up by the next.

type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

export type CleanupReport = {
  oldMessagesDeleted: Outcome<number>;
  hashesCleared: Outcome<number>;
  photos: Outcome<SweepReport>;
};

export type CleanupLog = Pick<Console, 'log' | 'error'>;

// A failure is caught here and kept by its message only. Thrown on, it would reach Nitro's task
// runner, which logs the whole error (CLAUDE.md § Access: log an error's message).
const attempt = <T>(job: () => Promise<T>): Promise<Outcome<T>> =>
  job().then(
    (value): Outcome<T> => ({ ok: true, value }),
    (error: unknown): Outcome<T> => ({ ok: false, message: error instanceof Error ? error.message : 'unknown error' }),
  );

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const photoParts = ({ removed, unknown, missing, limitReached }: SweepReport) => [
  counted(removed, 'photo removed', 'photos removed'),
  counted(unknown, 'unknown file', 'unknown files'),
  counted(missing, 'photo missing', 'photos missing'),
  ...(limitReached ? ['photo sweep stopped at its entry limit'] : []),
];

type LogPart = { summary: string[]; failure: string | null };

// A job's counts, or the word that it failed and a line of its own with the message.
const logPart = <T>(job: string, outcome: Outcome<T>, describe: (value: T) => string[]): LogPart =>
  (outcome.ok
    ? { summary: describe(outcome.value), failure: null }
    : { summary: [`${job} failed`], failure: `cleanup: ${job} failed: ${outcome.message}` });

const logLines = (report: CleanupReport): { summary: string; failures: string[] } => {
  const parts = [
    logPart('deleting old messages', report.oldMessagesDeleted, count => [counted(count, 'old message deleted', 'old messages deleted')]),
    logPart('clearing feedback hashes', report.hashesCleared, count => [counted(count, 'feedback hash cleared', 'feedback hashes cleared')]),
    logPart('photo sweep', report.photos, photoParts),
  ];
  return {
    summary: `cleanup: ${parts.flatMap(part => part.summary).join(', ')}`,
    failures: parts.flatMap(part => (part.failure === null ? [] : [part.failure])),
  };
};

export const runCleanup = async (db: Database, privateDir: string, log: CleanupLog = console): Promise<CleanupReport> => {
  // Old messages first, so the hashes cleared are those of messages that stay.
  const oldMessagesDeleted = await attempt(() => deleteOldFeedback(db, feedbackRetentionMonths));
  const hashesCleared = await attempt(() => purgeFeedbackIpHashes(db, feedbackHashRetentionDays));
  const photos = await attempt(() => sweepSuggestionPhotos(db, privateDir));
  const report = { oldMessagesDeleted, hashesCleared, photos };

  const { summary, failures } = logLines(report);
  log.log(summary);
  failures.forEach(failure => log.error(failure));
  return report;
};
