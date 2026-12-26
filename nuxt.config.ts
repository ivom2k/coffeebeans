import { fileURLToPath } from 'node:url';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n', '@nuxtjs/seo', 'nuxt-auth-utils', '@nuxt/ui', '@nuxt/eslint'],
  // In production Caddy serves the media volume at /media/. Locally the dev server serves the
  // same folder, read from disk on each request, so a new upload shows at once.
  $development: {
    nitro: {
      publicAssets: [{ baseURL: '/media', dir: fileURLToPath(new URL('./media', import.meta.url)), maxAge: 0 }],
    },
  },
  devtools: { enabled: true },
  app: {
    head: {
      // Separator from the brand canvas tab mockup: "Kohvioad – kohviubade hinnangud"
      templateParams: { separator: '–' },
    },
  },
  css: ['~/assets/css/main.css'],
  site: {
    url: 'https://kohvioad.eu',
    name: 'Kohvioad',
  },
  ui: {
    // Light mode only for the MVP: the design has no dark theme yet.
    colorMode: false,
  },
  runtimeConfig: {
    // Server-only. Set at runtime through NUXT_DATABASE_URL, so the built image holds no credentials.
    databaseUrl: '',
    // Where coffee photos are written (NUXT_MEDIA_DIR). Relative to the working directory, so
    // locally it is media/ in the repository; production mounts a volume at /app/media.
    mediaDir: 'media',
    // Where uploads nobody but the admin may see are written (NUXT_PRIVATE_MEDIA_DIR): a
    // suggestion's price-tag photo, until it is reviewed. No web server serves this folder;
    // production mounts a volume of its own at /app/media-private, on the app only.
    privateMediaDir: 'media-private',
    // Whether X-Forwarded-For says who is asking (NUXT_TRUST_PROXY). True only behind Caddy,
    // which sets it; anywhere else the header is the client's own claim, so the rate limiter
    // uses the connection's address instead.
    trustProxy: false,
    // The secret for the address hash stored with an anonymous feedback message
    // (NUXT_IP_HMAC_KEY, 32 characters or more). Its own secret rather than the session
    // password, so rotating one never breaks the other. Unset, feedback answers 503.
    ipHmacKey: '',
    session: {
      // Set at runtime through NUXT_SESSION_PASSWORD. Empty is the library's default too; it is
      // written out only because the type requires it.
      password: '',
      // 30 days from sign-in, not extended by use. h3 also checks the age stored inside the
      // sealed cookie, so a copied cookie stops working then too.
      maxAge: 60 * 60 * 24 * 30,
      // The library's default, written out because the CSRF defence rests on it: the browser
      // leaves the cookie off writes that another site starts. server/middleware/0.guard.ts
      // is the second check.
      cookie: { sameSite: 'lax' },
    },
  },
  // Public read pages and their APIs are cached and revalidated in the background, so most
  // views never reach Postgres. That's only safe because their output is identical for every
  // visitor; per-user parts render in the browser. Search stays uncached: each query differs.
  // A rating save empties this cache (server/utils/publicCache.ts).
  routeRules: {
    '/': { swr: 60 },
    '/kohv/**': { swr: 60 },
    '/brand/**': { swr: 60 },
    '/api/ranking': { swr: 60 },
    '/api/coffees/**': { swr: 60 },
    '/api/brands/**': { swr: 60 },
    // The signed-in user's own data, private notes included: never kept by a browser or proxy.
    '/api/me/**': { headers: { 'cache-control': 'private, no-store' } },
    // The admin renders in the browser only: its data is behind the role check, so the server
    // has nothing to render for a visitor, and nothing of it is ever cached or indexed.
    '/admin': { redirect: '/admin/kohvid' },
    '/admin/**': { ssr: false, robots: false, headers: { 'cache-control': 'private, no-store' } },
    '/api/admin/**': { headers: { 'cache-control': 'private, no-store' } },
  },
  experimental: {
    // On swr routes Nuxt would otherwise load a page's data from a separate _payload.json,
    // cached apart from the HTML: after a data change the two can disagree for up to a minute,
    // and the browser redraws fresh HTML with stale data. Inline on the first load, they come
    // from one render; _payload.json stays for in-app navigation.
    payloadExtraction: 'client',
  },
  compatibilityDate: '2025-07-15',
  nitro: {
    // The nightly cleanup (server/tasks/cleanup.ts, decisions log §5) runs inside the app, so no
    // other container holds the database password or a mount of the private photos. Nitro serves
    // its task routes only in development, so production gains no route; routes.test.ts holds
    // that. The schedule runs on the container's clock, which is UTC: 05:17 in Tallinn in winter,
    // 06:17 in summer. Off the hour, away from anything else timed to it.
    experimental: { tasks: true },
    scheduledTasks: { '17 3 * * *': ['cleanup'] },
  },
  typescript: {
    // Root-level tool configs aren't in any generated tsconfig; this makes `npm run check` cover them.
    // Paths are relative to .nuxt/, where the tsconfig is generated.
    nodeTsConfig: {
      include: ['../drizzle.config.ts', '../vitest.config.ts'],
    },
  },
  auth: {
    // The browser asks for the session after hydration; the server never renders it. The default
    // (server-first) keeps one visitor's session out of swr-cached pages only by detecting
    // Nitro's cache context, and per-user parts render in <ClientOnly> anyway.
    loadStrategy: 'client-only',
  },
  eslint: {
    config: {
      // ESLint Stylistic formats the code, so there is no separate formatter.
      stylistic: { semi: true, braceStyle: '1tbs' },
    },
  },
  i18n: {
    defaultLocale: 'et',
    strategy: 'prefix_except_default',
    locales: [{ code: 'et', language: 'et-EE', name: 'Eesti', file: 'et.json' }],
    // Cached pages must be identical for every visitor, so never redirect by browser language.
    detectBrowserLanguage: false,
  },
  icon: {
    // Icons come only from the locally installed @iconify-json/lucide. The default falls back to
    // the public Iconify API, which would send visitors' requests to a third party.
    fallbackToApi: false,
  },
});
