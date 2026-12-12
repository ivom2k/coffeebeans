import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countryCodes } from './countries.ts';
import { isRegionCode, originCodes, regionCodes } from './origins.ts';

const localesDir = new URL('../../i18n/locales/', import.meta.url);

// Every locale file, with the language its name gives (et.json, later ru.json).
const localeFiles = readdirSync(localesDir)
  .filter(file => file.endsWith('.json'))
  .map(file => ({
    language: file.replace(/\.json$/, ''),
    messages: JSON.parse(readFileSync(new URL(file, localesDir), 'utf8')) as { region?: Record<string, string> },
  }));

describe('regionCodes', () => {
  it('Should_ListEachRegionOnce_When_Read', () => {
    // Assert: three digits each, as the database CHECK allows, sorted so a new one is easy to place.
    expect(regionCodes.every(code => /^\d{3}$/.test(code))).toBe(true);
    expect(new Set(regionCodes).size).toBe(regionCodes.length);
    expect(regionCodes.toSorted()).toEqual(regionCodes);
  });

  it('Should_TellRegionsFromCountries_When_GivenEither', () => {
    // Assert
    expect(isRegionCode('419')).toBe(true);
    expect(isRegionCode('BR')).toBe(false);
    expect(isRegionCode('150')).toBe(false); // Europe: an M49 region, but no coffee grows there
  });
});

describe('region names in the locale files', () => {
  it('Should_FindAtLeastOneLocaleFile_When_Read', () => {
    // Assert: guards the tests below against passing on an empty folder.
    expect(localeFiles.map(file => file.language)).toContain('et');
  });

  it.each(localeFiles)('Should_NameEveryRegionAsCldrDoes_When_TheLocaleIs $language', ({ language, messages }) => {
    // Arrange: Node carries the full CLDR names that Chromium leaves out, so they are the reference.
    // A new locale file can copy its names from here.
    const cldr = new Intl.DisplayNames([language], { type: 'region', fallback: 'none' });
    const expected = Object.fromEntries(regionCodes.map(code => [code, cldr.of(code)]));

    // Assert: every region, nothing else, spelled as CLDR does ("Ladina-Ameerika" for 419).
    expect(messages.region).toEqual(expected);
  });
});

describe('originCodes', () => {
  it('Should_HoldEveryRegionAndCountryOnce_When_Combined', () => {
    // Assert
    expect(originCodes).toHaveLength(regionCodes.length + countryCodes.length);
    expect(new Set(originCodes).size).toBe(originCodes.length);
  });
});
