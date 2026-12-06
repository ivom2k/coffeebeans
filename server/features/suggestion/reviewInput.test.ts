import { describe, expect, it } from 'vitest';
import { maxReviewNoteLength } from '../../../shared/utils/suggestion.ts';
import { markDuplicateSchema, rejectSuggestionSchema, suggestionIdSchema } from './reviewInput.ts';

describe('suggestionIdSchema', () => {
  it.each(['1%2F..%2F..', '..%2F1', '0', '-3', '1.5', 'abc', ''])('Should_Refuse_When_TheIdIs %s', (id) => {
    // Act
    const result = suggestionIdSchema.safeParse({ id });

    // Assert
    expect(result.success).toBe(false);
  });

  it('Should_TakeTheNumber_When_TheIdIsDigits', () => {
    // Act
    const result = suggestionIdSchema.parse({ id: '42' });

    // Assert
    expect(result).toEqual({ id: 42 });
  });
});

describe('markDuplicateSchema', () => {
  it.each([
    ['both targets', { coffeeBeanId: 1, machineModelId: 2 }],
    ['neither', {}],
    ['an extra key', { coffeeBeanId: 1, note: 'x' }],
    ['a text id', { coffeeBeanId: '1' }],
  ])('Should_Refuse_When_TheBodyHas %s', (_case, body) => {
    // Act
    const result = markDuplicateSchema.safeParse(body);

    // Assert
    expect(result.success).toBe(false);
  });
});

describe('rejectSuggestionSchema', () => {
  it('Should_RequireANote_When_TheReasonIsOther', () => {
    // Act
    const results = [
      rejectSuggestionSchema.safeParse({ reason: 'OTHER', note: '   ' }),
      rejectSuggestionSchema.safeParse({ reason: 'OTHER' }),
    ];

    // Assert
    expect(results.map(result => result.success)).toEqual([false, false]);
  });

  it('Should_StoreNoNote_When_TheOptionalNoteIsBlank', () => {
    // Act
    const result = rejectSuggestionSchema.parse({ reason: 'NOT_SOLD_IN_ESTONIA', note: ' \n ' });

    // Assert
    expect(result).toEqual({ reason: 'NOT_SOLD_IN_ESTONIA', note: null });
  });

  it('Should_KeepTheLinesAndTrimTheNote_When_ItHasSeveralLines', () => {
    // Act
    const result = rejectSuggestionSchema.parse({ reason: 'OTHER', note: '  Esimene rida\r\nTeine rida  ' });

    // Assert
    expect(result.note).toBe('Esimene rida\nTeine rida');
  });

  it.each([
    ['too long', 'x'.repeat(maxReviewNoteLength + 1)],
    ['holding a NUL', 'Tere\u0000'],
  ])('Should_Refuse_When_TheNoteIs %s', (_case, note) => {
    // Act
    const result = rejectSuggestionSchema.safeParse({ reason: 'OTHER', note });

    // Assert
    expect(result.success).toBe(false);
  });

  it('Should_Refuse_When_TheReasonIsUnknown', () => {
    // Act
    const result = rejectSuggestionSchema.safeParse({ reason: 'SPAM', note: null });

    // Assert
    expect(result.success).toBe(false);
  });
});
