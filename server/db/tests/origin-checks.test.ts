import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '../client.ts';
import { coffeeBeanOrigin } from '../schema/index.ts';
import { closeTestDb, createCoffee, withRollback } from './helpers.ts';

// What the database refuses as a coffee's origin, whatever wrote the row: the API checks the
// exact lists, this CHECK only the shape. 23514 is Postgres' check_violation.
const checkViolation = { cause: { code: '23514', constraint: 'coffee_bean_origin_code_chk' } };

// A nested transaction is a savepoint, so a refused insert doesn't abort the test's transaction.
const inSavepoint = <T>(tx: Database, work: (savepoint: Database) => Promise<T>) => tx.transaction(work);

afterAll(closeTestDb);

describe('coffee_bean_origin checks', () => {
  it('Should_AcceptTheOrigin_When_ItIsACountryOrARegion', () => withRollback(async (tx) => {
    // Arrange
    const coffee = await createCoffee(tx);

    // Act
    const rows = await tx.insert(coffeeBeanOrigin)
      .values([{ coffeeBeanId: coffee.id, originCode: 'BR' }, { coffeeBeanId: coffee.id, originCode: '419' }])
      .returning({ originCode: coffeeBeanOrigin.originCode });

    // Assert
    expect(rows.map(row => row.originCode)).toEqual(['BR', '419']);
  }));

  it.each([
    ['a lower-case country', 'br'],
    ['a region without its leading zero', '19'],
    ['letters and digits mixed', 'B1'],
    ['a three-letter country code', 'BRA'],
    ['an empty string', ''],
  ])('Should_RefuseTheOrigin_When_ItIs %s', (_case, originCode) => withRollback(async (tx) => {
    // Arrange
    const coffee = await createCoffee(tx);

    // Act
    const insert = inSavepoint(tx, savepoint =>
      savepoint.insert(coffeeBeanOrigin).values({ coffeeBeanId: coffee.id, originCode }));

    // Assert
    await expect(insert).rejects.toMatchObject(checkViolation);
  }));
});
