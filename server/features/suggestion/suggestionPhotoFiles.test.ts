import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { newPhotoPath, readPhoto, removeReviewedPhoto, writePhoto } from './suggestionPhotoFiles.ts';

// writeFile is the real one unless a test makes it fail partway, as a full disk does.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');

let privateDir: string;
beforeAll(async () => {
  privateDir = await mkdtemp(join(tmpdir(), 'kohvioad-photo-files-'));
});
afterAll(async () => {
  await rm(privateDir, { recursive: true, force: true });
});

const storedFiles = () => readdir(join(privateDir, 'suggestion'));

describe('writePhoto', () => {
  it('Should_LeaveNoFileBehind_When_TheWriteFailsPartway', async () => {
    // Arrange: some bytes reach the disk, then it is full.
    vi.mocked(writeFile).mockImplementationOnce(async (file, _data, options) => {
      await actualFs.writeFile(file, 'half a photo', options);
      throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    });
    const photoPath = newPhotoPath();

    // Act
    const writing = writePhoto(privateDir, photoPath, Buffer.from('a whole photo'));

    // Assert: the error that stopped it, and no file left for no row.
    await expect(writing).rejects.toThrow('ENOSPC');
    expect(await storedFiles()).not.toContain(photoPath.replace('suggestion/', ''));
  });

  it('Should_KeepTheOtherFile_When_TheNameIsAlreadyTaken', async () => {
    // Arrange: another suggestion's photo under the same name.
    const photoPath = newPhotoPath();
    await mkdir(join(privateDir, 'suggestion'), { recursive: true });
    await actualFs.writeFile(join(privateDir, photoPath), 'the other photo');

    // Act
    const writing = writePhoto(privateDir, photoPath, Buffer.from('a new photo'));

    // Assert
    await expect(writing).rejects.toThrow('EEXIST');
    expect(await readFile(join(privateDir, photoPath), 'utf8')).toBe('the other photo');
  });
});

describe('readPhoto', () => {
  it('Should_AnswerTheBytes_When_TheFileExists', async () => {
    // Arrange
    const photoPath = newPhotoPath();
    await writePhoto(privateDir, photoPath, Buffer.from('a photo'));

    // Act
    const photo = await readPhoto(privateDir, photoPath);

    // Assert
    expect(photo?.toString()).toBe('a photo');
  });

  it('Should_AnswerNull_When_TheFileIsGone', async () => {
    // Act
    const photo = await readPhoto(privateDir, newPhotoPath());

    // Assert
    expect(photo).toBeNull();
  });

  it.each([
    'suggestion/../../etc/passwd',
    '../media/coffee/x.webp',
    'suggestion/0123456789abcdef0123456789abcdef.webp/..',
    'suggestion/0123456789ABCDEF0123456789ABCDEF.webp',
  ])('Should_RefuseWithoutReading_When_ThePathIs %s', async (photoPath) => {
    // Act
    const reading = readPhoto(privateDir, photoPath);

    // Assert
    await expect(reading).rejects.toThrow('Refusing a suggestion photo path');
  });
});

describe('removeReviewedPhoto', () => {
  it('Should_RemoveTheFile_When_TheReviewNamedOne', async () => {
    // Arrange
    const photoPath = newPhotoPath();
    await writePhoto(privateDir, photoPath, Buffer.from('a photo'));

    // Act
    await removeReviewedPhoto(privateDir, photoPath);

    // Assert
    expect(await storedFiles()).not.toContain(photoPath.replace('suggestion/', ''));
  });

  it('Should_LogAndCarryOn_When_TheFileCannotBeRemoved', async () => {
    // Arrange: a path the app never writes, so the removal refuses it.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    // Act
    const removing = removeReviewedPhoto(privateDir, 'suggestion/../elsewhere.webp');

    // Assert: the review has committed, so the handler still answers; only the message is logged.
    await expect(removing).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('Reviewed suggestion photo not removed'));
    logged.mockRestore();
  });

  it('Should_DoNothing_When_TheSuggestionHadNoPhoto', async () => {
    // Act
    const removing = removeReviewedPhoto(privateDir, null);

    // Assert
    await expect(removing).resolves.toBeUndefined();
  });
});
