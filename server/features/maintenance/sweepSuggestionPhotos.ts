import { lstat, opendir } from 'node:fs/promises';
import { isNotNull } from 'drizzle-orm';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';
import { photoFolderOf, removePhoto, statPhoto, storedPathOf } from '../suggestion/suggestionPhotoFiles.ts';

// Removes suggestion photos that no row names any more (decisions log §5, §6). A review deletes its
// photo right after it commits, and a refused upload deletes its own, so what is left here is a
// file one of those deletes missed. Anything the app doesn't write itself is left alone and only
// counted: this deletes in the private folder only, only names the server generates, only regular
// files, and never follows a link.

export type SweepOptions = {
  // A photo is written before its row commits (createSuggestion), so a younger file may belong to
  // a suggestion that is still being saved.
  minAgeMs: number;
  // Entries looked at in one run. The site holds at most 500 waiting photos; far more entries
  // means something else is writing here, which the log line then says.
  maxEntries: number;
  now: number;
};

export type SweepReport = {
  removed: number;
  // Entries the app never writes: another name, a folder, a link.
  unknown: number;
  // Waiting suggestions whose photo is not in the folder as a file.
  missing: number;
  limitReached: boolean;
};

const defaultOptions = { minAgeMs: 60 * 60_000, maxEntries: 10_000 };

type Verdict = 'removed' | 'unknown' | 'left';

const hasCode = (error: unknown, code: string) => error instanceof Error && 'code' in error && error.code === code;

const namedPhotoPaths = async (db: Database): Promise<ReadonlySet<string>> => {
  // Every path a row names, whatever its status: suggestion_image_chk allows one only while the
  // suggestion waits, and a file a row names is never this sweep's to remove.
  const rows = await db.select({ imagePath: suggestion.imagePath }).from(suggestion).where(isNotNull(suggestion.imagePath));
  return new Set(rows.flatMap(row => (row.imagePath === null ? [] : [row.imagePath])));
};

// The names in the folder, at most `max` of them. No folder yet means no photo was ever sent.
const listNames = async (folder: string, max: number): Promise<{ names: string[]; limitReached: boolean }> => {
  const folderStats = await lstat(folder).catch((error: unknown) => {
    if (hasCode(error, 'ENOENT')) {
      return null;
    }
    throw error;
  });
  if (folderStats === null) {
    return { names: [], limitReached: false };
  }
  // A link in place of the folder would point the sweep at files elsewhere.
  if (!folderStats.isDirectory()) {
    throw new Error('The suggestion photo folder is not a directory.');
  }
  const names: string[] = [];
  // Leaving the loop early closes the directory.
  for await (const entry of await opendir(folder)) {
    if (names.length === max) {
      return { names, limitReached: true };
    }
    names.push(entry.name);
  }
  return { names, limitReached: false };
};

const sweepOne = async (
  privateDir: string,
  name: string,
  named: ReadonlySet<string>,
  writtenBefore: number,
): Promise<Verdict> => {
  const photoPath = storedPathOf(name);
  if (photoPath === null) {
    return 'unknown';
  }
  const stats = await statPhoto(privateDir, photoPath);
  if (stats === null) {
    // Removed since the listing, by a review.
    return 'left';
  }
  if (!stats.isFile()) {
    return 'unknown';
  }
  if (named.has(photoPath) || stats.mtimeMs >= writtenBefore) {
    return 'left';
  }
  // unlink removes a link itself rather than its target, so a file swapped for one since the
  // lstat above still can't delete anything outside the folder.
  await removePhoto(privateDir, photoPath);
  return 'removed';
};

const countMissing = async (privateDir: string, named: ReadonlySet<string>): Promise<number> => {
  const stats = await Promise.all([...named].map(photoPath => statPhoto(privateDir, photoPath)));
  return stats.filter(stat => stat === null || !stat.isFile()).length;
};

export const sweepSuggestionPhotos = async (
  db: Database,
  privateDir: string,
  options: Partial<SweepOptions> = {},
): Promise<SweepReport> => {
  const { minAgeMs, maxEntries, now } = { ...defaultOptions, now: Date.now(), ...options };
  // Read before the folder is listed. A row that commits after this read names a file written
  // moments before it, which is younger than minAgeMs and so stays.
  const named = await namedPhotoPaths(db);
  const { names, limitReached } = await listNames(photoFolderOf(privateDir), maxEntries);

  const verdicts: Verdict[] = [];
  // One at a time: a run touches few files, and the disk is shared with the database.
  for (const name of names) {
    verdicts.push(await sweepOne(privateDir, name, named, now - minAgeMs));
  }
  return {
    removed: verdicts.filter(verdict => verdict === 'removed').length,
    unknown: verdicts.filter(verdict => verdict === 'unknown').length,
    missing: await countMissing(privateDir, named),
    limitReached,
  };
};
