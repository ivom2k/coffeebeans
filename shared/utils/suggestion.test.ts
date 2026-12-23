import { describe, expect, it } from 'vitest';
import { suggestionProblems, type SuggestionDraft } from './suggestion';

const coffee: SuggestionDraft = { type: 'COFFEE_BEAN', name: '', url: '', hasPhoto: false, manufacturer: '', model: '' };
const machine: SuggestionDraft = { ...coffee, type: 'MACHINE_MODEL' };

describe('suggestionProblems', () => {
  it.each([
    ['a name', { name: 'Valtorre Crema Scura' }],
    ['a link', { url: 'https://pood.example/kohv' }],
    ['a link with spaces around it', { url: '  https://pood.example/kohv ' }],
    ['a photo', { hasPhoto: true }],
  ])('Should_FindNothing_When_CoffeeHas %s', (_, filled) => {
    // Act
    const problems = suggestionProblems({ ...coffee, ...filled });

    // Assert
    expect(problems).toEqual([]);
  });

  it.each([['nothing', {}], ['only spaces', { name: '  ', url: ' ' }]])('Should_AskForOneAtTheName_When_CoffeeHas %s', (_, filled) => {
    // Act
    const problems = suggestionProblems({ ...coffee, ...filled });

    // Assert
    expect(problems).toEqual(['name']);
  });

  // The server refuses a bad link even beside a name or a photo, so the form has to as well.
  it.each(['pood.example/kohv', 'javascript:alert(1)', 'https://'])('Should_PointAtTheLink_When_ItIsNotOne (%s)', (url) => {
    // Act
    const problems = suggestionProblems({ ...coffee, name: 'Valtorre', hasPhoto: true, url });

    // Assert
    expect(problems).toEqual(['url']);
  });

  it('Should_PointAtBothFields_When_MachineIsEmpty', () => {
    // Act
    const problems = suggestionProblems({ ...machine, manufacturer: ' ' });

    // Assert
    expect(problems).toEqual(['manufacturer', 'model']);
  });

  // What was typed on the coffee side stays there and must not hold a machine back.
  it('Should_IgnoreTheCoffeeFields_When_SuggestingAMachine', () => {
    // Act
    const problems = suggestionProblems({ ...machine, manufacturer: 'Jura', model: 'E8', url: 'not a link' });

    // Assert
    expect(problems).toEqual([]);
  });
});
