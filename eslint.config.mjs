// @ts-check
// Nuxt generates the base config (Vue, TypeScript, Stylistic) during `nuxt prepare`.
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import { getDefaultSelectors } from 'eslint-plugin-better-tailwindcss/defaults';
import withNuxt from './.nuxt/eslint.config.mjs';

// CLAUDE.md § Access: every image is decoded through one module, which switches off the loaders
// the site doesn't accept before any upload can reach them.
const sharpOnlyInDecoder = { name: 'sharp', message: 'Decode images through server/features/media/imageDecoder.ts.' };

// The nightly cleanup deletes feedback and photos. Only the scheduled task runs it, so no request
// can, and no handler can be one import away from it.
const maintenanceOnlyInTasks = {
  // The second pattern is a sibling feature's relative import.
  group: ['**/features/maintenance/*', '../maintenance/*'],
  message: 'Deletes data on a schedule: only server/tasks/ imports it.',
};

export default withNuxt(
  {
    rules: {
      // CLAUDE.md: never v-html on user-supplied text. A trusted use needs an explicit disable comment.
      'vue/no-v-html': 'error',
      'no-restricted-imports': ['error', { paths: [sharpOnlyInDecoder], patterns: [maintenanceOnlyInTasks] }],
      // CLAUDE.md § Access: the client's address is read in one place, which knows when the
      // forwarded header can be trusted. Read anywhere else, the visitor picks their own address.
      // getRequestURL() gives the path as sent, where `%73` still hides an `s` that the router sees.
      'no-restricted-syntax': ['error',
        { selector: 'CallExpression[callee.name=\'getRequestIP\']', message: 'Use clientSubject() from server/utils/client.ts.' },
        { selector: 'CallExpression[callee.name=\'getRequestURL\']', message: 'Use routedPath(event.path) from server/features/security/requestPath.ts.' },
        { selector: 'Literal[value=/^x-forwarded-for$/i]', message: 'Use clientSubject() from server/utils/client.ts.' },
      ],
    },
  },
  {
    // CLAUDE.md § Access: these read drafts or other users' suggestions, so only admin handlers
    // import them. A public or /api/me/ handler that did would show them to whoever asks. The
    // sharp and cleanup rules are repeated: this entry replaces the one above for these files.
    files: ['server/api/**/*.ts'],
    ignores: ['server/api/admin/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [sharpOnlyInDecoder],
        patterns: [{
          group: [
            '**/features/catalogue/listCatalogueCoffees*',
            '**/features/catalogue/getCoffeeForEditing*',
            '**/features/suggestion/getSuggestionForReview*',
            '**/features/suggestion/listPendingSuggestions*',
          ],
          message: 'Reads drafts or other users’ suggestions: import it only from server/api/admin/.',
        }, maintenanceOnlyInTasks],
      }],
    },
  },
  {
    // The task that runs the cleanup.
    files: ['server/tasks/**'],
    rules: { 'no-restricted-imports': ['error', { paths: [sharpOnlyInDecoder] }] },
  },
  {
    // The decoder itself, and tests, which build and inspect images.
    files: ['server/features/media/imageDecoder.ts', '**/*.test.ts', 'server/tests/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // The one reader, and tests, which send the header to show it isn't believed.
    files: ['server/utils/client.ts', '**/*.test.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    // Tailwind class checks, the same ones the VS Code Tailwind extension shows, so they also
    // run in `npm run lint` and CI. No ordering or wrapping rules: they would only restyle.
    files: ['**/*.vue', '**/*.ts'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: {
      // The plugin reads the theme from here. Nuxt UI's `#build/ui.css` import resolves to its
      // static fallback outside Nuxt, which registers the same token names (bg-default, text-muted).
      'better-tailwindcss': {
        entryPoint: 'app/assets/css/main.css',
        selectors: [
          ...getDefaultSelectors(),
          // Nuxt UI's per-instance overrides: :ui="{ base: '…' }" in templates…
          { kind: 'attribute', name: '^(:|v-bind:)?ui$', match: [{ type: 'objectValues' }] },
          // …and the theme-wide ones in app.config.ts.
          { kind: 'callee', name: '^defineAppConfig$', match: [{ type: 'objectValues', path: 'class$' }] },
        ],
      },
    },
    rules: {
      ...betterTailwindcss.configs.correctness.rules,
      'better-tailwindcss/enforce-canonical-classes': 'error',
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-deprecated-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
    },
  },
);
