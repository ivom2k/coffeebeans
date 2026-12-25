import { describe, expect, it } from 'vitest';
import { allowedStatuses, coffeeProblems, speciesShare, type CoffeeFormDraft } from './catalogue';

describe('speciesShare', () => {
  it('Should_AcceptTheBlend_When_PercentagesAddUpTo100', () => {
    // Act
    const share = speciesShare([{ percentage: 80 }, { percentage: 20 }]);

    // Assert
    expect(share).toEqual({ total: 100, allQuantified: true, valid: true });
  });

  it('Should_RejectTheBlend_When_EveryPercentageIsGivenButTheSumIsNot100', () => {
    // Act
    const share = speciesShare([{ percentage: 80 }, { percentage: 30 }]);

    // Assert
    expect(share).toEqual({ total: 110, allQuantified: true, valid: false });
  });

  it('Should_AcceptTheBlend_When_SomeSpeciesHaveNoPercentage', () => {
    // Act: "Arabica & Robusta", or one number on the bag and not the other.
    const unquantified = speciesShare([{ percentage: null }, { percentage: null }]);
    const partly = speciesShare([{ percentage: 70 }, { percentage: null }]);

    // Assert
    expect(unquantified.valid).toBe(true);
    expect(partly).toEqual({ total: 70, allQuantified: false, valid: true });
  });

  it('Should_AcceptNoSpecies_When_TheBagDoesNotSay', () => {
    // Act
    const share = speciesShare([]);

    // Assert
    expect(share).toEqual({ total: 0, allQuantified: false, valid: true });
  });
});

describe('allowedStatuses', () => {
  it.each([null, 'DRAFT'] as const)('Should_OfferEveryStatus_When_TheCoffeeWasNeverPublic (%s)', (saved) => {
    // Act
    const statuses = allowedStatuses(saved);

    // Assert
    expect(statuses).toEqual(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
  });

  it.each(['PUBLISHED', 'ARCHIVED'] as const)('Should_LeaveOutDraft_When_TheCoffeeHasBeenPublic (%s)', (saved) => {
    // Act
    const statuses = allowedStatuses(saved);

    // Assert
    expect(statuses).toEqual(['PUBLISHED', 'ARCHIVED']);
  });
});

describe('coffeeProblems', () => {
  const complete: CoffeeFormDraft = {
    brandId: 1,
    name: 'Crema Dolce',
    slug: 'vallozzi-crema-dolce',
    species: [{ key: 1, percentage: '70' }, { key: 2, percentage: '30' }],
    packages: [{ key: 3, sizeG: '1000', gtin: '2001234500012' }, { key: 4, sizeG: '250', gtin: '' }],
  };

  it('Should_FindNothing_When_TheCoffeeIsComplete', () => {
    // Act
    const problems = coffeeProblems(complete);

    // Assert
    expect(problems).toEqual([]);
  });

  it('Should_ListTheFieldsInFormOrder_When_NothingIsFilledIn', () => {
    // Act
    const problems = coffeeProblems({
      brandId: undefined, name: ' ', slug: '', species: [], packages: [{ key: 3, sizeG: '', gtin: '' }],
    });

    // Assert
    expect(problems).toEqual(['brand', 'name', 'slug', 'size-3']);
  });

  it.each(['0', '100001', '250 g', '2,5'])('Should_NameTheRow_When_ItsSizeIsNoWholeNumberOfGrams (%s)', (sizeG) => {
    // Act
    const problems = coffeeProblems({ ...complete, packages: [{ key: 3, sizeG, gtin: '' }] });

    // Assert
    expect(problems).toEqual(['size-3']);
  });

  it('Should_NameBothRows_When_TheyHaveTheSameBarcode', () => {
    // Arrange: once as EAN-13, once padded.
    const packages = [{ key: 3, sizeG: '1000', gtin: '2001234500012' }, { key: 4, sizeG: '500', gtin: '02001234500012' }];

    // Act
    const problems = coffeeProblems({ ...complete, packages });

    // Assert
    expect(problems).toEqual(['gtin-3', 'gtin-4']);
  });

  it.each(['0', '101', '33,3', 'pool'])('Should_NameTheRow_When_ItsPercentageIsNoWholeNumberUpTo100 (%s)', (percentage) => {
    // Act: it used to be saved as "no percentage", without a word.
    const problems = coffeeProblems({ ...complete, species: [{ key: 1, percentage }, { key: 2, percentage: '' }] });

    // Assert
    expect(problems).toEqual(['percentage-1']);
  });

  it('Should_NameTheTotal_When_ThePercentagesDoNotAddUp', () => {
    // Act
    const problems = coffeeProblems({ ...complete, species: [{ key: 1, percentage: '70' }, { key: 2, percentage: '20' }] });

    // Assert
    expect(problems).toEqual(['speciesTotal']);
  });
});
