import { mkdir, mkdtemp, readdir, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';
import { closeTestDb, createUser, withRollback } from '../../db/tests/helpers.ts';
import { newPhotoPath } from '../suggestion/suggestionPhotoFiles.ts';
import { sweepSuggestionPhotos } from './sweepSuggestionPhotos.ts';

const hourMs = 60 * 60_000;

let privateDir: string;
let elsewhere: string;
beforeEach(async () => {
  privateDir = await mkdtemp(join(tmpdir(), 'kohvioad-sweep-'));
  elsewhere = await mkdtemp(join(tmpdir(), 'kohvioad-sweep-elsewhere-'));
});
afterEach(async () => {
  await rm(privateDir, { recursive: true, force: true });
  await rm(elsewhere, { recursive: true, force: true });
});
afterAll(closeTestDb);

const folder = () => join(privateDir, 'suggestion');
const listed = async () => (await readdir(folder())).toSorted();
const nameOf = (photoPath: string) => photoPath.replace('suggestion/', '');

// A file in the photo folder, last written `ageMs` ago.
const putFile = async (name: string, ageMs: number) => {
  await mkdir(folder(), { recursive: true });
  const file = join(folder(), name);
  await writeFile(file, 'a photo');
  const writtenAt = new Date(Date.now() - ageMs);
  await utimes(file, writtenAt, writtenAt);
};

const waitingWithPhoto = async (tx: Database, photoPath: string) => {
  const user = await createUser(tx);
  await tx.insert(suggestion).values({
    suggestionType: 'COFFEE_BEAN', userId: user.id, details: { name: 'Jõuluöö', url: null }, imagePath: photoPath,
  });
};

// Windows creates a link only in developer mode or as an administrator; elsewhere the test runs.
const linkOrSkip = async (target: string, path: string, type: 'file' | 'junction', skip: () => void) => {
  try {
    await symlink(target, path, type);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EPERM') {
      skip();
    }
    throw error;
  }
};

describe('sweepSuggestionPhotos', () => {
  it('Should_RemoveTheFile_When_NoRowNamesItAndItIsOld', () => withRollback(async (tx) => {
    // Arrange: a photo whose review committed but whose delete failed.
    const orphan = nameOf(newPhotoPath());
    await putFile(orphan, 2 * hourMs);

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert
    expect(report).toEqual({ removed: 1, unknown: 0, missing: 0, limitReached: false });
    expect(await listed()).toEqual([]);
  }));

  it('Should_KeepTheFile_When_AWaitingSuggestionNamesIt', () => withRollback(async (tx) => {
    // Arrange: a suggestion that has waited for days.
    const photoPath = newPhotoPath();
    await putFile(nameOf(photoPath), 72 * hourMs);
    await waitingWithPhoto(tx, photoPath);

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert
    expect(report).toEqual({ removed: 0, unknown: 0, missing: 0, limitReached: false });
    expect(await listed()).toEqual([nameOf(photoPath)]);
  }));

  it('Should_KeepTheFile_When_ItWasWrittenWithinTheLastHour', () => withRollback(async (tx) => {
    // Arrange: createSuggestion writes the photo before its row commits, so a fresh file with no
    // row yet may be a suggestion still being saved.
    const fresh = nameOf(newPhotoPath());
    await putFile(fresh, hourMs - 60_000);

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert
    expect(report.removed).toBe(0);
    expect(await listed()).toEqual([fresh]);
  }));

  it('Should_LeaveAndCountTheEntry_When_ItsNameIsNotOneTheAppWrites', () => withRollback(async (tx) => {
    // Arrange: old files that no row names, none of them a name the app writes.
    const hex = nameOf(newPhotoPath()).replace('.webp', '');
    const strangers = ['notes.txt', `${hex.toUpperCase()}.webp`, `${hex}.jpg`, `${hex}a.webp`].toSorted();
    for (const name of strangers) {
      await putFile(name, 72 * hourMs);
    }

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert
    expect(report).toEqual({ removed: 0, unknown: strangers.length, missing: 0, limitReached: false });
    expect(await listed()).toEqual(strangers);
  }));

  it('Should_LeaveAndCountTheEntry_When_AFolderHasAPhotosName', () => withRollback(async (tx) => {
    // Arrange
    const name = nameOf(newPhotoPath());
    await mkdir(join(folder(), name), { recursive: true });
    await writeFile(join(folder(), name, 'inside.webp'), 'a photo');

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir, { now: Date.now() + 72 * hourMs });

    // Assert
    expect(report).toEqual({ removed: 0, unknown: 1, missing: 0, limitReached: false });
    expect(await readdir(join(folder(), name))).toEqual(['inside.webp']);
  }));

  it('Should_LeaveTheLinkAndItsTarget_When_AnEntryWithAPhotosNameIsALink', ({ skip }) => withRollback(async (tx) => {
    // Arrange: a link with a photo's name, pointing at an old file outside the folder.
    const target = join(elsewhere, 'precious.webp');
    await writeFile(target, 'not a suggestion photo');
    await mkdir(folder(), { recursive: true });
    const name = nameOf(newPhotoPath());
    await linkOrSkip(target, join(folder(), name), 'file', skip);

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir, { now: Date.now() + 72 * hourMs });

    // Assert
    expect(report).toEqual({ removed: 0, unknown: 1, missing: 0, limitReached: false });
    expect(await listed()).toEqual([name]);
    expect(await readdir(elsewhere)).toEqual(['precious.webp']);
  }));

  it('Should_RefuseToSweep_When_ThePhotoFolderIsALink', ({ skip }) => withRollback(async (tx) => {
    // Arrange: the folder itself points elsewhere, at an old file with a photo's name.
    const name = nameOf(newPhotoPath());
    await writeFile(join(elsewhere, name), 'not a suggestion photo');
    await linkOrSkip(elsewhere, folder(), 'junction', skip);

    // Act
    const sweeping = sweepSuggestionPhotos(tx, privateDir, { now: Date.now() + 72 * hourMs });

    // Assert
    await expect(sweeping).rejects.toThrow('The suggestion photo folder is not a directory.');
    expect(await readdir(elsewhere)).toEqual([name]);
  }));

  it('Should_ReportNothing_When_NoPhotoWasEverSent', () => withRollback(async (tx) => {
    // Act: the folder is created with the first photo.
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert
    expect(report).toEqual({ removed: 0, unknown: 0, missing: 0, limitReached: false });
  }));

  it('Should_CountTheSuggestion_When_ThePhotoItNamesIsGone', () => withRollback(async (tx) => {
    // Arrange: a waiting suggestion whose file was lost, and one whose file is there.
    const lost = newPhotoPath();
    const present = newPhotoPath();
    await waitingWithPhoto(tx, lost);
    await waitingWithPhoto(tx, present);
    await putFile(nameOf(present), 2 * hourMs);

    // Act
    const report = await sweepSuggestionPhotos(tx, privateDir);

    // Assert: counted only, nothing changed.
    expect(report).toEqual({ removed: 0, unknown: 0, missing: 1, limitReached: false });
    expect(await listed()).toEqual([nameOf(present)]);
  }));

  it('Should_StopAtTheLimitAndRemoveTheRestNextTime_When_TheFolderHoldsMoreOrphans', () => withRollback(async (tx) => {
    // Arrange
    for (let file = 0; file < 3; file++) {
      await putFile(nameOf(newPhotoPath()), 2 * hourMs);
    }

    // Act
    const first = await sweepSuggestionPhotos(tx, privateDir, { maxEntries: 2 });
    const second = await sweepSuggestionPhotos(tx, privateDir, { maxEntries: 2 });

    // Assert
    expect(first).toEqual({ removed: 2, unknown: 0, missing: 0, limitReached: true });
    expect(second).toEqual({ removed: 1, unknown: 0, missing: 0, limitReached: false });
    expect(await listed()).toEqual([]);
  }));
});
