import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '../client.ts';
import { brand } from '../schema/index.ts';
import { commitWhen } from '../transaction.ts';
import { closeTestDb, withRollback } from './helpers.ts';

afterAll(closeTestDb);

const brandsSlugged = (tx: Database, slug: string) => tx.$count(brand, eq(brand.slug, slug));

describe('commitWhen', () => {
  it('Should_RollBackTheWritesAndStillAnswer_When_TheResultIsRefused', () => withRollback(async (tx) => {
    // Act: a row written, then a result the caller refuses.
    const result = await commitWhen<{ kind: 'kept' | 'refused' }>(tx, value => value.kind === 'kept', async (inner) => {
      await inner.insert(brand).values({ name: 'Tagasi', slug: 'tagasi' });
      return { kind: 'refused' };
    });

    // Assert
    expect(result).toEqual({ kind: 'refused' });
    expect(await brandsSlugged(tx, 'tagasi')).toBe(0);
  }));

  it('Should_KeepTheWrites_When_TheResultIsKept', () => withRollback(async (tx) => {
    // Act
    const result = await commitWhen(tx, value => value === 'kept', async (inner) => {
      await inner.insert(brand).values({ name: 'Jääb', slug: 'jaab' });
      return 'kept';
    });

    // Assert
    expect(result).toBe('kept');
    expect(await brandsSlugged(tx, 'jaab')).toBe(1);
  }));

  it('Should_RethrowAndRollBack_When_TheBodyFails', () => withRollback(async (tx) => {
    // Act
    const failing = commitWhen(tx, () => true, async (inner) => {
      await inner.insert(brand).values({ name: 'Viga', slug: 'viga' });
      throw new Error('Something broke');
    });

    // Assert
    await expect(failing).rejects.toThrow('Something broke');
    expect(await brandsSlugged(tx, 'viga')).toBe(0);
  }));
});
