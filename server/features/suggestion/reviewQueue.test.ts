import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '../../db/client.ts';
import { suggestion } from '../../db/schema/index.ts';
import {
  closeTestDb, createBrand, createCoffee, createManufacturer, createMachineModel, createUser, required, withRollback,
} from '../../db/tests/helpers.ts';
import { coffeeNeedle, findPendingPhotoPath, getSuggestionForReview, linkWords } from './getSuggestionForReview.ts';
import { listPendingSuggestions } from './listPendingSuggestions.ts';
import { rejectSuggestion } from './rejectSuggestion.ts';

afterAll(closeTestDb);

type Insert = typeof suggestion.$inferInsert;

const photoPath = 'suggestion/00112233445566778899aabbccddeeff.webp';

const add = async (tx: Database, row: Omit<Insert, 'userId'>) => {
  const user = await createUser(tx);
  const [inserted] = await tx.insert(suggestion).values({ ...row, userId: user.id }).returning({ id: suggestion.id });
  return required(inserted).id;
};

// The similar coffees' ids, for a coffee suggestion; none for anything else.
const similarCoffeeIds = (found: Awaited<ReturnType<typeof getSuggestionForReview>>) =>
  (found?.type === 'COFFEE_BEAN' ? found.similar.map(row => row.id) : []);

const coffee = (name: string | null, url: string | null = null, extra: Partial<Insert> = {}) =>
  ({ suggestionType: 'COFFEE_BEAN' as const, details: { name, url }, ...extra });

describe('listPendingSuggestions', () => {
  it('Should_ListOnlyTheWaitingOnesOldestFirst_When_TheAdminOpensTheQueue', () => withRollback(async (tx) => {
    // Arrange
    const newer = await add(tx, coffee('Uuem', null, { createdAt: new Date('2026-11-20') }));
    const older = await add(tx, coffee('Vanem', 'https://pood.example/vanem', { createdAt: new Date('2026-11-10'), imagePath: photoPath }));
    const reviewed = await add(tx, coffee('Üle vaadatud', null, { createdAt: new Date('2026-11-01') }));
    await rejectSuggestion(tx, reviewed, { reason: 'NOT_ENOUGH_INFO', note: null });

    // Act
    const queue = await listPendingSuggestions(tx);

    // Assert: whether there is a photo, never where it is.
    expect(queue.map(item => item.id)).toEqual([older, newer]);
    expect(queue[0]).toEqual({
      id: older,
      createdAt: '2026-11-10T00:00:00.000Z',
      hasPhoto: true,
      type: 'COFFEE_BEAN',
      details: { name: 'Vanem', url: 'https://pood.example/vanem' },
    });
    expect(JSON.stringify(queue)).not.toContain(photoPath);
  }));

  it('Should_DropTheLinkAndKeepTheRow_When_AStoredRowWasEditedByHand', () => withRollback(async (tx) => {
    // Arrange: a link no form would take, and a machine with its fields gone.
    await add(tx, coffee('Käsitsi', 'javascript:alert(1)'));
    await add(tx, { suggestionType: 'MACHINE_MODEL', details: { brand: 'x' } });

    // Act
    const queue = await listPendingSuggestions(tx);

    // Assert
    expect(queue.map(item => item.details)).toEqual([
      { name: 'Käsitsi', url: null },
      { manufacturer: '', model: '', kind: null },
    ]);
  }));
});

describe('getSuggestionForReview', () => {
  it('Should_ListSimilarCoffeesDraftsIncluded_When_TheNameLooksLikeThem', () => withRollback(async (tx) => {
    // Arrange: the canvas's example, and a coffee of another brand that shares nothing.
    const brand = await createBrand(tx, { name: 'Röstla' });
    const draft = await createCoffee(tx, { brandId: brand.id, name: 'Talveöö 2026', status: 'DRAFT' });
    const published = await createCoffee(tx, { brandId: brand.id, name: 'Hommik' });
    await createCoffee(tx, { name: 'Crema Scura' });
    const id = await add(tx, coffee('röstla jõuluöö'));

    // Act
    const found = await getSuggestionForReview(tx, id);

    // Assert
    expect(found?.type).toBe('COFFEE_BEAN');
    expect(similarCoffeeIds(found).toSorted()).toEqual([draft.id, published.id].toSorted());
    expect(found?.similar).toContainEqual({ id: draft.id, brandName: 'Röstla', name: 'Talveöö 2026', status: 'DRAFT' });
  }));

  it('Should_SearchWithTheLinksWords_When_TheSuggestionHasNoName', () => withRollback(async (tx) => {
    // Arrange
    const brand = await createBrand(tx, { name: 'Paulig' });
    const presidentti = await createCoffee(tx, { brandId: brand.id, name: 'Presidentti Gold' });
    const id = await add(tx, coffee(null, 'https://www.pood.example/tooted/paulig-presidentti-gold-kohvioad-1kg/123456'));

    // Act
    const found = await getSuggestionForReview(tx, id);

    // Assert
    expect(similarCoffeeIds(found)).toContain(presidentti.id);
  }));

  it('Should_FindNothingToCompare_When_ThereIsOnlyAPhoto', () => withRollback(async (tx) => {
    // Arrange
    await createCoffee(tx);
    const id = await add(tx, coffee(null, null, { imagePath: photoPath }));

    // Act
    const found = await getSuggestionForReview(tx, id);

    // Assert
    expect(found).toMatchObject({ hasPhoto: true, similar: [] });
  }));

  it('Should_ListSimilarModels_When_TheSuggestionIsForAMachine', () => withRollback(async (tx) => {
    // Arrange
    const jura = await createManufacturer(tx, { name: 'Jura' });
    const e8 = await createMachineModel(tx, { manufacturerId: jura.id, name: 'E8' });
    const id = await add(tx, { suggestionType: 'MACHINE_MODEL', details: { manufacturer: 'JURA', model: 'E 8', kind: null } });

    // Act
    const found = await getSuggestionForReview(tx, id);

    // Assert
    expect(found?.similar).toContainEqual({ modelId: e8.id, manufacturerName: 'Jura', modelName: 'E8', kind: 'AUTOMATIC' });
  }));

  it('Should_AnswerNull_When_TheSuggestionWasReviewed', () => withRollback(async (tx) => {
    // Arrange
    const id = await add(tx, coffee('Kapslid'));
    await rejectSuggestion(tx, id, { reason: 'NOT_WHOLE_BEANS', note: null });

    // Act
    const found = await getSuggestionForReview(tx, id);

    // Assert
    expect(found).toBeNull();
  }));
});

describe('findPendingPhotoPath', () => {
  it('Should_NameThePhotoOnlyWhileTheSuggestionWaits_When_ItIsReviewed', () => withRollback(async (tx) => {
    // Arrange
    const id = await add(tx, coffee(null, null, { imagePath: photoPath }));
    const before = await findPendingPhotoPath(tx, id);

    // Act
    await rejectSuggestion(tx, id, { reason: 'NOT_ENOUGH_INFO', note: null });

    // Assert
    expect(before).toBe(photoPath);
    expect(await findPendingPhotoPath(tx, id)).toBeNull();
  }));
});

describe('linkWords', () => {
  it.each([
    ['https://pood.example/tooted/paulig-presidentti-1kg', 'paulig presidentti 1kg'],
    ['https://pood.example/kohv/r%C3%B6stla-j%C3%B5ulu%C3%B6%C3%B6.html', 'röstla jõuluöö'],
    ['https://pood.example/p/crema-scura/987654/', 'crema scura'],
    ['https://pood.example/kohv/%E0%A4%A-crema', 'E0 A4 A crema'],
    ['https://pood.example/', null],
    ['https://pood.example/12345', null],
    ['not a link', null],
    [null, null],
  ])('Should_TakeTheLastNamedPart_When_TheLinkIs %s', (url, words) => {
    // Act
    const result = linkWords(url);

    // Assert
    expect(result).toBe(words);
  });

  it('Should_PreferTheTypedName_When_ThereIsOne', () => {
    // Act
    const needle = coffeeNeedle({ name: 'Crema Scura', url: 'https://pood.example/midagi-muud' });

    // Assert
    expect(needle).toBe('Crema Scura');
  });
});
