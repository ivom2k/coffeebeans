import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { plannedLanguages } from './languages.ts';

// The language a locale file's name starts with: `ru` for both ru.json and ru-RU.json.
const translated = readdirSync(new URL('../../i18n/locales/', import.meta.url))
  .filter(file => file.endsWith('.json'))
  .map(file => file.split(/[-.]/)[0]);

describe('plannedLanguages', () => {
  it('Should_LeaveOutEveryLanguage_When_ItHasALocaleFile', () => {
    // Act
    const alreadyTranslated = plannedLanguages.filter(({ code }) => translated.includes(code));

    // Assert: 'et' guards against passing on an empty or moved folder.
    expect(translated).toContain('et');
    expect(alreadyTranslated).toEqual([]);
  });
});
