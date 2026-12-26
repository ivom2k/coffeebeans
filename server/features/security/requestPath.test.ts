import { describe, expect, it } from 'vitest';
import { isAmbiguousPath, routedPath } from './requestPath.ts';

describe('routedPath', () => {
  it.each([
    ['a plain path', '/api/search', '/api/search'],
    ['a query', '/api/search?q=a/b/', '/api/search'],
    ['capitals', '/API/Search', '/api/search'],
    ['trailing slashes', '/api/search//', '/api/search'],
    ['a slash inside', '/api/me/machines/7/', '/api/me/machines/7'],
    ['the home page', '/', ''],
  ])('Should_GiveTheSpellingRulesUse_When_ItHas %s', (_case, path, expected) => {
    // Act
    const routed = routedPath(path);

    // Assert
    expect(routed).toBe(expected);
  });

  it('Should_StayFast_When_APathIsMostlySlashes', () => {
    // Arrange: about what fits in Node's 16 KB of headers.
    const path = `/${'/'.repeat(15_000)}x`;
    const start = performance.now();

    // Act
    for (let request = 0; request < 100; request++) {
      routedPath(path);
    }

    // Assert: a few milliseconds; the quadratic pattern takes seconds.
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('isAmbiguousPath', () => {
  it.each(['//', '//x/admin/kohvid', '/admin//kohvid', '/otsing//', '/%2Fadmin', '/admin%2fkohvid'])('Should_BeTrue_When_ThePathIs %s', (path) => {
    // Act
    const ambiguous = isAmbiguousPath(path);

    // Assert
    expect(ambiguous).toBe(true);
  });

  it.each(['/', '/kohv/crema/', '/otsing?q=a//b', '/api/auth/google?redirect=%2Fkonto'])('Should_BeFalse_When_ThePathIs %s', (path) => {
    // Act
    const ambiguous = isAmbiguousPath(path);

    // Assert
    expect(ambiguous).toBe(false);
  });
});
