import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Vitest doesn't put .env into process.env. CI has no .env file and sets the variables directly.
if (existsSync('.env')) {
  process.loadEnvFile();
}

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['server/db/tests/global-setup.ts'],
    // All test files share one database. Running them one at a time keeps lock waits
    // between their transactions out of the picture.
    fileParallelism: false,
    // Two sets, each with its own npm script and CI job, since the second needs browsers installed.
    projects: [
      {
        extends: true,
        test: { name: 'server', include: ['shared/**/*.test.ts', 'server/**/*.test.ts'] },
      },
      {
        extends: true,
        // A page under load takes longer than Vitest's five seconds for a unit test.
        test: { name: 'browser', include: ['server/tests/*.browser.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
      },
    ],
  },
});
