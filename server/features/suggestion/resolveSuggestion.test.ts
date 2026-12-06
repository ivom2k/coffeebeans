import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';
import { closeTestDb, createCoffee, createMachineModel, createUser, required, withRollback } from '../../db/tests/helpers.ts';
import { markSuggestionDuplicate } from './markSuggestionDuplicate.ts';
import { rejectSuggestion } from './rejectSuggestion.ts';
import { resolveSuggestion } from './resolveSuggestion.ts';

afterAll(closeTestDb);

const photoPath = 'suggestion/0123456789abcdef0123456789abcdef.webp';

const addCoffeeSuggestion = async (tx: Database, extra: Partial<typeof suggestion.$inferInsert> = {}) => {
  const user = await createUser(tx);
  const [row] = await tx.insert(suggestion)
    .values({ suggestionType: 'COFFEE_BEAN', userId: user.id, details: { name: 'Jõuluöö', url: null }, imagePath: photoPath, ...extra })
    .returning({ id: suggestion.id });
  return required(row).id;
};

const addMachineSuggestion = async (tx: Database) => {
  const user = await createUser(tx);
  const [row] = await tx.insert(suggestion)
    .values({ suggestionType: 'MACHINE_MODEL', userId: user.id, details: { manufacturer: 'Jura', model: 'E8', kind: null } })
    .returning({ id: suggestion.id });
  return required(row).id;
};

const reviewColumns = async (tx: Database, id: number) => required((await tx.select({
  status: suggestion.status,
  resultingCoffeeBeanId: suggestion.resultingCoffeeBeanId,
  resultingMachineModelId: suggestion.resultingMachineModelId,
  reviewReason: suggestion.reviewReason,
  reviewNote: suggestion.reviewNote,
  imagePath: suggestion.imagePath,
  reviewed: suggestion.reviewedAt,
  resultSeenAt: suggestion.resultSeenAt,
}).from(suggestion).where(eq(suggestion.id, id)))[0]);

describe('resolveSuggestion', () => {
  it('Should_SetExactlyTheApprovalsColumnsAndDropThePhoto_When_ACoffeeIsApproved', () => withRollback(async (tx) => {
    // Arrange
    const coffee = await createCoffee(tx, { status: 'DRAFT' });
    const id = await addCoffeeSuggestion(tx);

    // Act
    const result = await resolveSuggestion(tx, id, { status: 'APPROVED', coffeeBeanId: coffee.id });

    // Assert: the old path comes back, for the caller to remove the file after the commit.
    expect(result).toEqual({ kind: 'resolved', imagePath: photoPath });
    expect(await reviewColumns(tx, id)).toEqual({
      status: 'APPROVED',
      resultingCoffeeBeanId: coffee.id,
      resultingMachineModelId: null,
      reviewReason: null,
      reviewNote: null,
      imagePath: null,
      reviewed: expect.any(Date),
      resultSeenAt: null,
    });
  }));

  it('Should_SetExactlyTheRejectionsColumns_When_ASuggestionIsRejected', () => withRollback(async (tx) => {
    // Arrange
    const id = await addCoffeeSuggestion(tx);

    // Act
    const result = await rejectSuggestion(tx, id, { reason: 'OTHER', note: 'Seda müüakse ainult Soomes.' });

    // Assert
    expect(result).toEqual({ kind: 'resolved', imagePath: photoPath });
    expect(await reviewColumns(tx, id)).toEqual({
      status: 'REJECTED',
      resultingCoffeeBeanId: null,
      resultingMachineModelId: null,
      reviewReason: 'OTHER',
      reviewNote: 'Seda müüakse ainult Soomes.',
      imagePath: null,
      reviewed: expect.any(Date),
      resultSeenAt: null,
    });
  }));

  it('Should_PointAtTheExistingModel_When_AMachineIsADuplicate', () => withRollback(async (tx) => {
    // Arrange
    const model = await createMachineModel(tx);
    const id = await addMachineSuggestion(tx);

    // Act
    const result = await markSuggestionDuplicate(tx, id, { machineModelId: model.id });

    // Assert: a machine suggestion has no photo to hand back.
    expect(result).toEqual({ kind: 'resolved', imagePath: null });
    expect(await reviewColumns(tx, id)).toMatchObject({
      status: 'DUPLICATE', resultingCoffeeBeanId: null, resultingMachineModelId: model.id, reviewReason: null, imagePath: null,
    });
  }));

  it('Should_RefuseTheSecondOutcome_When_TheSuggestionIsAlreadyReviewed', () => withRollback(async (tx) => {
    // Arrange
    const coffee = await createCoffee(tx);
    const id = await addCoffeeSuggestion(tx);
    await rejectSuggestion(tx, id, { reason: 'NOT_WHOLE_BEANS', note: null });

    // Act
    const second = await markSuggestionDuplicate(tx, id, { coffeeBeanId: coffee.id });

    // Assert: the first outcome stands.
    expect(second).toEqual({ kind: 'alreadyReviewed' });
    expect(await reviewColumns(tx, id)).toMatchObject({ status: 'REJECTED', reviewReason: 'NOT_WHOLE_BEANS', resultingCoffeeBeanId: null });
  }));

  it('Should_AnswerNotFound_When_NoSuchSuggestionExists', () => withRollback(async (tx) => {
    // Act
    const result = await rejectSuggestion(tx, 2_000_000_000, { reason: 'NOT_ENOUGH_INFO', note: null });

    // Assert
    expect(result).toEqual({ kind: 'notFound' });
  }));

  it.each([
    ['a coffee for a machine suggestion', 'machine', 'coffee'],
    ['a model for a coffee suggestion', 'coffee', 'machine'],
  ] as const)('Should_RefuseTheOutcome_When_ItNames %s', (_case, suggested, target) => withRollback(async (tx) => {
    // Arrange
    const coffee = await createCoffee(tx);
    const model = await createMachineModel(tx);
    const id = suggested === 'machine' ? await addMachineSuggestion(tx) : await addCoffeeSuggestion(tx);

    // Act
    const result = await markSuggestionDuplicate(tx, id, target === 'coffee' ? { coffeeBeanId: coffee.id } : { machineModelId: model.id });

    // Assert
    expect(result).toEqual({ kind: 'wrongType' });
    expect(await reviewColumns(tx, id)).toMatchObject({ status: 'PENDING', reviewed: null });
  }));

  it.each(['NOT_WHOLE_BEANS', 'NOT_SOLD_IN_ESTONIA'] as const)(
    'Should_RefuseACoffeeOnlyReason_When_RejectingAMachine (%s)',
    reason => withRollback(async (tx) => {
      // Arrange
      const id = await addMachineSuggestion(tx);

      // Act
      const result = await rejectSuggestion(tx, id, { reason, note: null });

      // Assert
      expect(result).toEqual({ kind: 'wrongType' });
    }),
  );

  it.each(['NOT_ENOUGH_INFO', 'OTHER'] as const)('Should_RejectAMachine_When_TheReasonSuitsIt (%s)', reason => withRollback(async (tx) => {
    // Arrange
    const id = await addMachineSuggestion(tx);

    // Act
    const result = await rejectSuggestion(tx, id, { reason, note: 'Mudel jäi teadmata.' });

    // Assert
    expect(result).toEqual({ kind: 'resolved', imagePath: null });
  }));

  it('Should_AnswerUnknownTargetAndKeepItWaiting_When_TheDuplicatesCoffeeDoesNotExist', () => withRollback(async (tx) => {
    // Arrange
    const id = await addCoffeeSuggestion(tx);

    // Act
    const result = await markSuggestionDuplicate(tx, id, { coffeeBeanId: 2_000_000_000 });

    // Assert: rolled back, photo and all.
    expect(result).toEqual({ kind: 'unknownTarget' });
    expect(await reviewColumns(tx, id)).toMatchObject({ status: 'PENDING', imagePath: photoPath });
  }));
});
