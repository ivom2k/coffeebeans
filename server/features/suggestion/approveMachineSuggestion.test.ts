import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { MachineCatalogueInput } from '../../../shared/types/machine.ts';
import type { Database } from '../../db/client.ts';
import { machineManufacturer, machineModel, suggestion } from '../../db/schema/index.ts';
import {
  closeTestDb, createManufacturer, createUser, required, withRollback,
} from '../../db/tests/helpers.ts';
import { approveMachineSuggestion } from './approveMachineSuggestion.ts';

afterAll(closeTestDb);

const addSuggestion = async (tx: Database, type: 'COFFEE_BEAN' | 'MACHINE_MODEL' = 'MACHINE_MODEL') => {
  const user = await createUser(tx);
  const [row] = await tx.insert(suggestion).values(type === 'MACHINE_MODEL'
    ? { suggestionType: type, userId: user.id, details: { manufacturer: 'Melitta', model: 'Barista TS', kind: 'AUTOMATIC' } }
    : { suggestionType: type, userId: user.id, details: { name: 'Jõuluöö', url: null } })
    .returning({ id: suggestion.id });
  return required(row).id;
};

const newManufacturer = (overrides: Partial<MachineCatalogueInput> = {}): MachineCatalogueInput => ({
  manufacturer: { name: 'Melitta', slug: 'melitta' },
  name: 'Barista TS',
  slug: 'barista-ts',
  kind: 'AUTOMATIC',
  ...overrides,
});

const statusOf = async (tx: Database, id: number) => required((await tx
  .select({ status: suggestion.status, modelId: suggestion.resultingMachineModelId })
  .from(suggestion).where(eq(suggestion.id, id)))[0]);

const manufacturersSlugged = (tx: Database, slug: string) => tx.$count(machineManufacturer, eq(machineManufacturer.slug, slug));

describe('approveMachineSuggestion', () => {
  it('Should_AddTheManufacturerAndModelAndResolve_When_BothAreNew', () => withRollback(async (tx) => {
    // Arrange
    const id = await addSuggestion(tx);

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer());

    // Assert
    expect(result).toEqual({ kind: 'approved', machineModelId: expect.any(Number), imagePath: null });
    const modelId = result.kind === 'approved' ? result.machineModelId : 0;
    const [model] = await tx
      .select({ manufacturer: machineManufacturer.name, name: machineModel.name, slug: machineModel.slug, kind: machineModel.kind })
      .from(machineModel)
      .innerJoin(machineManufacturer, eq(machineManufacturer.id, machineModel.manufacturerId))
      .where(eq(machineModel.id, modelId));
    expect(model).toEqual({ manufacturer: 'Melitta', name: 'Barista TS', slug: 'barista-ts', kind: 'AUTOMATIC' });
    expect(await statusOf(tx, id)).toEqual({ status: 'APPROVED', modelId });
  }));

  it('Should_AddTheModelUnderIt_When_TheManufacturerIsPicked', () => withRollback(async (tx) => {
    // Arrange
    const manufacturer = await createManufacturer(tx);
    const id = await addSuggestion(tx);

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer({ manufacturer: { id: manufacturer.id } }));

    // Assert
    expect(result.kind).toBe('approved');
    expect(await tx.$count(machineModel, eq(machineModel.manufacturerId, manufacturer.id))).toBe(1);
  }));

  it.each([
    ['manufacturer name', { manufacturer: { name: 'Melitta', slug: 'melitta-2' } }, 'manufacturerNameTaken'],
    ['manufacturer slug', { manufacturer: { name: 'Melitta Group', slug: 'melitta' } }, 'manufacturerSlugTaken'],
  ] as const)('Should_AnswerTheConflict_When_TheNewManufacturersIsTaken: %s', (_case, overrides, reason) => withRollback(async (tx) => {
    // Arrange
    await tx.insert(machineManufacturer).values({ name: 'Melitta', slug: 'melitta' });
    const id = await addSuggestion(tx);

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer(overrides));

    // Assert
    expect(result).toEqual({ kind: 'conflict', conflict: { reason } });
    expect(await statusOf(tx, id)).toEqual({ status: 'PENDING', modelId: null });
  }));

  it.each([
    ['model name', { slug: 'barista-ts-2' }, 'modelNameTaken'],
    ['model slug', { name: 'Barista TS Smart' }, 'modelSlugTaken'],
  ] as const)('Should_AnswerTheConflict_When_TheModelsIsTakenUnderThatManufacturer: %s', (_case, overrides, reason) => withRollback(async (tx) => {
    // Arrange
    const manufacturer = await createManufacturer(tx);
    await tx.insert(machineModel).values({ manufacturerId: manufacturer.id, name: 'Barista TS', slug: 'barista-ts', kind: 'AUTOMATIC' });
    const id = await addSuggestion(tx);

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer({ manufacturer: { id: manufacturer.id }, ...overrides }));

    // Assert
    expect(result).toEqual({ kind: 'conflict', conflict: { reason } });
  }));

  it('Should_AddOneModel_When_TheSameFormIsSavedTwice', () => withRollback(async (tx) => {
    // Arrange
    const id = await addSuggestion(tx);
    await approveMachineSuggestion(tx, id, newManufacturer());

    // Act: a second click, with another manufacturer so only the review can refuse it.
    const second = await approveMachineSuggestion(tx, id, newManufacturer({ manufacturer: { name: 'Melitta Uus', slug: 'melitta-uus' } }));

    // Assert
    expect(second).toEqual({ kind: 'alreadyReviewed' });
    expect(await manufacturersSlugged(tx, 'melitta-uus')).toBe(0);
  }));

  it('Should_AnswerUnknownManufacturer_When_ThePickedOneIsGone', () => withRollback(async (tx) => {
    // Arrange
    const id = await addSuggestion(tx);

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer({ manufacturer: { id: 2_000_000_000 } }));

    // Assert
    expect(result).toEqual({ kind: 'unknownManufacturer' });
    expect(await statusOf(tx, id)).toEqual({ status: 'PENDING', modelId: null });
  }));

  it('Should_RefuseAndAddNothing_When_TheSuggestionIsForACoffee', () => withRollback(async (tx) => {
    // Arrange
    const id = await addSuggestion(tx, 'COFFEE_BEAN');

    // Act
    const result = await approveMachineSuggestion(tx, id, newManufacturer());

    // Assert
    expect(result).toEqual({ kind: 'wrongType' });
    expect(await manufacturersSlugged(tx, 'melitta')).toBe(0);
  }));
});
