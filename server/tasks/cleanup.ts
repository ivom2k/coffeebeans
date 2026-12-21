import { runCleanup } from '../features/maintenance/runCleanup.ts';

// The nightly cleanup, scheduled in nuxt.config.ts (decisions log §5). Nitro serves no route for
// tasks in production; in development /_nitro/tasks/cleanup runs it at once and answers its report.
export default defineTask({
  meta: {
    name: 'cleanup',
    description: 'Deletes old feedback, clears old address hashes and removes suggestion photos left behind.',
  },
  async run() {
    try {
      return { result: await runCleanup(useDb(), useRuntimeConfig().privateMediaDir) };
    } catch (error) {
      // runCleanup catches each job's failure itself; this catches what comes before them, such as
      // a missing database URL, so that Nitro's runner never logs a whole error.
      console.error(`cleanup: failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return {};
    }
  },
});
