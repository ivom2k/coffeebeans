import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// @nuxtjs/i18n points every import of these packages at the copy at the top of node_modules, so
// they only work at one version. `npm audit fix` moves some of them and not the others, which
// broke the build on 2026-12-26, and a smaller mismatch would build and run unnoticed.
const i18nPackages = ['vue-i18n', '@intlify/core', '@intlify/core-base', '@intlify/shared', '@intlify/message-compiler'];

const lockfile = JSON.parse(readFileSync(fileURLToPath(new URL('../../package-lock.json', import.meta.url)), 'utf8')) as {
  packages: Record<string, { version?: string }>;
};

describe('lockfile', () => {
  it('Should_HoldOneVersionOfVueI18n_When_ItsPackagesAreInstalled', () => {
    // Act: a build tool's own copies of the old version 10 never reach the app.
    const versions = i18nPackages.flatMap(name => Object.entries(lockfile.packages)
      .filter(([path, { version }]) => path.endsWith(`node_modules/${name}`) && !version?.startsWith('10.'))
      .map(([path, { version }]) => ({ path, version })));

    // Assert
    expect(versions).toHaveLength(i18nPackages.length);
    expect(new Set(versions.map(({ version }) => version)).size, JSON.stringify(versions)).toBe(1);
  });
});
