import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { CoffeeEditorInput } from '../../../shared/types/catalogue.ts';
import type { Database } from '../../db/client.ts';
import { coffeeBean, suggestion } from '../../db/schema/index.ts';
import { closeTestDb, createBrand, createCoffee, createUser, required, withRollback } from '../../db/tests/helpers.ts';
import { coffeeInputSchema } from '../catalogue/catalogueInput.ts';
import { approveCoffeeSuggestion } from './approveCoffeeSuggestion.ts';
import { rejectSuggestion } from './rejectSuggestion.ts';

afterAll(closeTestDb);

const photoPath = 'suggestion/fedcba9876543210fedcba9876543210.webp';

// Through the API's schema, as the handler passes it.
const coffeeInput = (brandId: number, overrides: Partial<CoffeeEditorInput> = {}): CoffeeEditorInput => coffeeInputSchema.parse({
  brandId,
  name: 'Jõuluöö',
  slug: 'rostla-jouluoo',
  status: 'DRAFT',
  roastLevel: null,
  packages: [{ sizeG: 250, gtin: '2001234500012' }],
  species: [],
  origins: [],
  descriptions: { et: null },
  ...overrides,
});

const addSuggestion = async (tx: Database, type: 'COFFEE_BEAN' | 'MACHINE_MODEL' = 'COFFEE_BEAN') => {
  const user = await createUser(tx);
  const [row] = await tx.insert(suggestion).values(type === 'COFFEE_BEAN'
    ? { suggestionType: type, userId: user.id, details: { name: 'röstla jõuluöö', url: null }, imagePath: photoPath }
    : { suggestionType: type, userId: user.id, details: { manufacturer: 'Jura', model: 'E8', kind: null } })
    .returning({ id: suggestion.id });
  return required(row).id;
};

const statusOf = async (tx: Database, id: number) =>
  required((await tx.select({ status: suggestion.status, coffeeId: suggestion.resultingCoffeeBeanId, imagePath: suggestion.imagePath })
    .from(suggestion).where(eq(suggestion.id, id)))[0]);

const coffeesNamed = (tx: Database, slug: string) => tx.$count(coffeeBean, eq(coffeeBean.slug, slug));

describe('approveCoffeeSuggestion', () => {
  it('Should_CreateTheCoffeeAndResolveTheSuggestion_When_TheFormIsSaved', () => withRollback(async (tx) => {
    // Arrange
    const brand = await createBrand(tx);
    const id = await addSuggestion(tx);

    // Act
    const result = await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id));

    // Assert
    expect(result).toEqual({ kind: 'approved', coffeeId: expect.any(Number), imagePath: photoPath });
    const coffeeId = result.kind === 'approved' ? result.coffeeId : 0;
    expect(await statusOf(tx, id)).toEqual({ status: 'APPROVED', coffeeId, imagePath: null });
    const [coffee] = await tx.select({ name: coffeeBean.name, status: coffeeBean.status }).from(coffeeBean).where(eq(coffeeBean.id, coffeeId));
    expect(coffee).toEqual({ name: 'Jõuluöö', status: 'DRAFT' });
  }));

  it('Should_LeaveItWaitingAndCreateNoCoffee_When_TheCoffeeConflicts', () => withRollback(async (tx) => {
    // Arrange: the slug is taken.
    const brand = await createBrand(tx);
    await createCoffee(tx, { brandId: brand.id, slug: 'rostla-jouluoo', name: 'Teine' });
    const id = await addSuggestion(tx);

    // Act
    const result = await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id));

    // Assert: the form shows the conflict, and the photo is still there for the next try.
    expect(result).toEqual({ kind: 'conflict', conflict: { reason: 'slugTaken' } });
    expect(await statusOf(tx, id)).toEqual({ status: 'PENDING', coffeeId: null, imagePath: photoPath });
    expect(await coffeesNamed(tx, 'rostla-jouluoo')).toBe(1);
  }));

  it('Should_CreateNoCoffee_When_TheSuggestionWasReviewedMeanwhile', () => withRollback(async (tx) => {
    // Arrange: another tab rejected it while the form was open.
    const brand = await createBrand(tx);
    const id = await addSuggestion(tx);
    await rejectSuggestion(tx, id, { reason: 'NOT_ENOUGH_INFO', note: null });

    // Act
    const result = await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id));

    // Assert
    expect(result).toEqual({ kind: 'alreadyReviewed' });
    expect(await coffeesNamed(tx, 'rostla-jouluoo')).toBe(0);
  }));

  it('Should_CreateOneCoffee_When_TheSameFormIsSavedTwice', () => withRollback(async (tx) => {
    // Arrange
    const brand = await createBrand(tx);
    const id = await addSuggestion(tx);
    await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id));

    // Act: a second click, with another slug so only the review can refuse it.
    const second = await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id, { name: 'Jõuluöö 2', slug: 'rostla-jouluoo-2' }));

    // Assert
    expect(second).toEqual({ kind: 'alreadyReviewed' });
    expect(await coffeesNamed(tx, 'rostla-jouluoo-2')).toBe(0);
  }));

  it('Should_RefuseAndCreateNothing_When_TheSuggestionIsForAMachine', () => withRollback(async (tx) => {
    // Arrange
    const brand = await createBrand(tx);
    const id = await addSuggestion(tx, 'MACHINE_MODEL');

    // Act
    const result = await approveCoffeeSuggestion(tx, id, coffeeInput(brand.id));

    // Assert
    expect(result).toEqual({ kind: 'wrongType' });
    expect(await coffeesNamed(tx, 'rostla-jouluoo')).toBe(0);
  }));

  it('Should_AnswerUnknownBrandAndKeepItWaiting_When_TheBrandIsGone', () => withRollback(async (tx) => {
    // Arrange
    const id = await addSuggestion(tx);

    // Act
    const result = await approveCoffeeSuggestion(tx, id, coffeeInput(2_000_000_000));

    // Assert
    expect(result).toEqual({ kind: 'unknownBrand' });
    expect(await statusOf(tx, id)).toMatchObject({ status: 'PENDING' });
  }));
});
