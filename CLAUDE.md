# kohvioad

Public site for rating roasted whole coffee beans sold in Estonia (kohvioad.eu), so shoppers can check a coffee before buying it. The core use is a phone in a store aisle: build mobile-first and keep pages fast.

This is a solo learning project. When you touch infrastructure (Dockerfile, Compose, Caddy, DNS, CI), explain what each part does and why, not only what to type.

## Stack

- Nuxt 4 with Vue `<script setup lang="ts">` and TypeScript, as one project: UI under `app/`, API as Nitro routes under `server/api/`. Public pages are server-rendered. Only server code touches the database.
- PostgreSQL 18 through Drizzle ORM 0.45 and the `pg` driver, with drizzle-kit migrations. Local Postgres runs in `docker-compose.yml`.
- Tests: Vitest, with `playwright-core` for the few that need a browser.
- Google sign-in (OIDC) via `nuxt-auth-utils`, sessions in sealed cookies.
- UI components: Nuxt UI v4. It sets up Tailwind v4 itself, so don't add a separate Tailwind module.
- `@nuxtjs/i18n` and `@nuxtjs/seo`; sharp for image processing.
- Production: Docker Compose on one Pilvio VPS in Tallinn, behind Caddy. CI/CD: GitHub Actions builds the images, pushes them to GHCR and deploys; the server only pulls.
- Development happens on Windows and production on Linux, so `package.json` scripts must run on both (no `rm -rf`, no inline `VAR=value`).
- Zod for schema validation.
- Scheduled work runs as Nitro scheduled tasks inside the app (`server/tasks/`), never a cron container.
- Ask before adding any dependency.

## Layout

One Nuxt project, with top-level folders split by where the code runs. Inside each folder, organise by feature (vertical slices), not by technical layer, and use the same feature name across folders.

- `app/` runs during SSR and in the browser: `pages/` is the router (folder path = URL), `layouts/` holds the page shells, plus `components/<feature>/`, `composables/use*.ts`, and `middleware/` for route guards (UX only, never access control).
- `shared/` holds plain TypeScript imported by both sides: DTOs in `shared/types/`, pure helpers (GTIN, score formatting) in `shared/utils/`. It imports from neither `app/` nor `server/`.
- `server/` never reaches the browser: `api/` (endpoints), `features/<feature>/<useCase>.ts` (queries and commands), `db/schema/` (Drizzle tables, views via `.existing()`), `db/migrations/` (generated and custom SQL), `middleware/` (numbered because Nitro runs them in file-name order: `0.guard` for the path, origin and body-size checks, `1.session`, `2.admin`, `3.rateLimit`), `plugins/` (Nitro hooks, such as the browser cache header on cached routes), `tasks/` (scheduled work, as thin as a handler: the nightly cleanup in `features/maintenance/`), `utils/` (cross-cutting helpers such as `useDb()`, `requireUser()` and `clientSubject()`).
- `media/` (gitignored) holds coffee photos uploaded in development, which the dev server serves at `/media/`; production writes them to the `media` volume, which Caddy serves.
- `media-private/` (gitignored) holds uploads only the admin may see. Nothing serves it; production writes them to the `media_private` volume, mounted on the app alone.
- `Dockerfile` (root) builds the production images: `app`, and `migrate` for migrations and the seed. `deploy/` holds what runs on the server: `compose.yaml`, `caddy/Caddyfile`, `deploy.sh` and the runbook `README.md`.
- Relative imports under `server/db/` end in `.ts` and use no path aliases: the seed script runs on Node's built-in TypeScript support, which resolves neither extensionless imports nor aliases. `server/features/` follows the same rule and uses no Nuxt auto-imports, because plain Vitest, without Nuxt, runs the feature tests that sit next to them.
- UI text lives in `i18n/locales/`.
- Handlers stay thin: validate, check auth, call one feature function, map the result to a status code. Feature functions are plain async functions that take `db` (or a transaction) as their first argument. No classes, repositories or service layers.
- Import feature modules explicitly; only `server/utils/` is auto-imported. Public handlers import only feature code that reads the summary views (a lint rule keeps the feature modules that read drafts or other users' suggestions to `server/api/admin/`); the signed-in user's own rows go through `server/api/me/`. Another lint rule keeps `server/features/maintenance/`, which deletes data, to `server/tasks/`: no other module imports it, not even an admin handler (it checks `import` statements, not `import()`).
- `useFetch` serialises its result into the page source, so anything a public endpoint returns must be fit for every visitor. Per-user UI goes inside `<ClientOnly>`, and fetches `/api/me/` data with `server: false`.
- App code never imports from `server/`; it calls `$fetch` or `useFetch`. Nuxt blocks only some of these imports.

## Commands

- `npm run dev`: dev server at http://localhost:3000.
- `npm run check`: lint (any warning fails; Tailwind classes included) and type check, the same as CI runs on every push to `main`. Run it before handing back a change.
- `npm run lint:fix`: fixes lint findings and formatting. ESLint Stylistic is the formatter; there is no Prettier.
- `npm run build`: production build.
- `npm test`: Vitest. Drops and recreates the `_test` database in `TEST_DATABASE_URL`, migrates it, then runs the tests, each in a rolled-back transaction. One test, `server/tests/routes.test.ts`, builds the app (one to three minutes) and runs it against that database to check that no public route returns private data, shows a draft or sets a cookie, that a suggestion's photo is refused unless it is a real JPEG, PNG or WebP and is stored only in the private folder, that the admin's photo route sends it only as an image and only while the suggestion waits, that any review deletes it, that a user's markup carried into a coffee stays inert in its page, that one user never sees or marks another's suggestions, that cached routes tell browsers to check back, that every admin endpoint refuses anyone but an admin and every `/api/me/` endpoint refuses a visitor, that every endpoint that writes refuses a request from another site and a body over its limit and has a rate-limit rule, that an admin's save reaches cached pages at once, that a 404 page arrives with its content, that the routes Nitro serves only in development, such as its task routes, are not in the build, that an admin page isn't rendered on the server or cached when its path is spelled another way, that a path which could be read in two ways is a 404, that another spelling of a path gets the same rate limit and session check, and that a refusal is never stored by the browser; it commits its own rows and removes them. A new page or endpoint must be added to its route tables, which a test checks.
- `npm run test:browser`: the few browser tests (`server/tests/pages.browser.ts`): builds the app and drives it in Chromium, Firefox and WebKit, in CI in Chromium and WebKit. It uses the same `_test` database, so don't run it beside `npm test`. The browsers belong to the `playwright-core` version, pinned to the one in the `tedi-vue` repository so both share a download: change the two together, and fetch the browsers with `npx playwright-core install chromium firefox webkit`.
- `npm run db:generate`: a migration from changes in `server/db/schema/`. Add `-- --custom --name=<name>` for an empty file for hand-written SQL. Review the generated SQL before migrating.
- `npm run db:migrate`: applies pending migrations to `NUXT_DATABASE_URL`.
- `npm run db:seed`: the fictional seed, into a freshly migrated database only.

The database commands and both test commands need the Compose Postgres running (`docker compose up -d`, which Ivo runs). Keep this section in step with `package.json`.

Deploys: a push to `main` deploys once the `check`, `test`, `browser` and `image` jobs pass. Server operations are in `deploy/README.md`; Ivo runs them.

## Git

Solo project: commits go straight to `main`, with no feature branches or pull requests.

## Rules

### Access, privacy and security

- Reading needs no account. Rating and suggestions require sign-in. Feedback needs none and is guarded by a honeypot, an in-app rate limit and a length cap.
- Public routes get rating data only from the views `coffee_bean_rating_summary` and `coffee_bean_machine_issue_summary`, never from `rating` itself: `rating.private_note` is visible only to its author.
- Public pages are cached with Nitro `swr` route rules, so their server output must be identical for every visitor. Anything per-user (the visitor's own rating, watchlist state, the signed-in header) renders in the browser. Code behind a cached route (its page, and every handler the page or the browser calls there) never reads the session user: Nitro renders it with the request's context, user included, and caches the result for everyone. A write that changes public output calls `clearPublicPageCache()` after its transaction commits.
- Code behind a cached route never sets a cookie either: Nitro stores the render's response headers, `Set-Cookie` included, and replays them to every visitor.
- Admin endpoints live under `server/api/admin/` and check the role on the server: `server/middleware/2.admin.ts` refuses non-admins before a body is read, and each handler calls `requireAdmin()` first. Admin pages render only in the browser (`ssr: false`). Hidden UI is not access control.
- The database stores no email and no name. Sign-in requests only the `openid` scope.
- A server middleware loads the user for every request with a session and clears the session if the account no longer exists or is anonymised.
- No cookie before sign-in. Handlers read the user from `requireUser()` or `event.context.user`, never `getUserSession()`, which starts a session and sets a cookie when there is none.
- Never hard-delete a user: account deletion calls `anonymise_user()`. `rating.user_id` has no cascade on purpose.
- Every uploaded image is re-encoded with sharp, auto-rotated first, which strips EXIF and GPS. Images are decoded only through `server/features/media/imageDecoder.ts`, which switches off every loader but JPEG, PNG and WebP; no other file imports sharp (a lint rule). An upload handler reads its body inside a place from its own `createUploadGate()` (`server/features/security/uploadGate.ts`: a few at once, one per account) and only through `readUpload()` (`uploadRead.ts`: a deadline, and an end as soon as the client leaves). It takes `withImageSlot()` only around the decode, once the body has arrived. Encoding goes through `encodeImage()`, so a file that is broken past its header gets a 422, not a 500.
- Suggestion photos get random names, live under `privateMediaDir`, which no web server mounts, are shown only through an authenticated admin route, and are deleted at review.
- IP addresses are stored only as an HMAC-SHA256 with a server secret, and only for anonymous feedback. The client's address is read only through `clientSubject()` in `server/utils/client.ts`, never from `getRequestIP()` or the forwarded header (a lint rule): it alone knows when that header can be trusted.
- Postgres is never public: Compose publishes it as `127.0.0.1:5432:5432` or not at all, because Docker's iptables rules bypass ufw.
- The repository is public. No secrets, real catalogue data or photos go into git; secrets live in GitHub Secrets and on the server, and git holds only a small fictional seed.
- State changes only through POST, PUT, PATCH or DELETE, never GET. The session cookie is `SameSite=Lax`, which browsers still send when another site links here, so a GET that writes could be triggered from anywhere. The OAuth callback is the one exception, guarded by its `state` cookie.
- Every request passes `server/middleware/0.guard.ts` first: a path with an empty segment or an encoded slash is a 404, a write must come from this origin (subdomains don't count), a body is capped per route, and JSON is taken only as `application/json`. Never exempt a route from it. A route that takes an upload adds a row to `server/features/security/bodyLimits.ts` and a matcher to `deploy/caddy/Caddyfile`, which `@otherBodies` then leaves out; a JSON endpoint needs nothing.
- Code that checks a request's path reads `routedPath(event.path)` (`server/features/security/requestPath.ts`), never `getRequestURL()` (a lint rule): h3 routes the decoded path, so a check on the path as sent misses `/api/%73earch`.
- Every endpoint that writes has a row in `writeRoutes` in `server/tests/routes.test.ts` and a rule in `server/features/security/rateLimits.ts`, as does an uncached read that reaches Postgres for a visitor. Cached routes have no rule: the route cache answers them.
- A handler under `server/api/me/` calls `requireUser()` before it reads a body, and every query for the user's own rows filters on that user's id, never on an id from the request alone.
- Whatever a visitor or user can create is bounded: a length on every string, a size on every array and upload (from `Content-Length`, before the body is read), a count of rows per account, and a site-wide count wherever opening more accounts would get around that.
- Every text field the API takes, in a body or a query, goes through `textSchema()` (`server/features/security/textInput.ts`), never a bare `z.string()`: it trims, normalises line endings and refuses control characters, so a NUL is a 400 instead of a 500 from Postgres. Codes, slugs and GTINs keep their own stricter checks; a slug in a route goes through `requireSlugParam()` (`server/utils/slugParam.ts`).
- A URL from user input is accepted only as `http:` or `https:`, shown with `rel="noopener noreferrer nofollow"`, and never fetched by the server. It reaches the database and an `href` only through `toHttpUrl()` (`shared/utils/httpUrl.ts`): in the API's schema, and again in the component that renders it.
- A path from a request that becomes a redirect or a link goes through `toLocalPath()` or `toPagePath()` (`shared/utils/localPath.ts`), on the server and again in the component that renders it.
- File paths come from names the server generated, never from request input, and are checked against the expected pattern before a read or a delete.
- Logs hold no request bodies, cookies, tokens or full IP addresses: log an error's message, not the error or the request.
- The API sends no CORS headers: only this site's own pages call it.

### Database

- Conventions: `bigint GENERATED ALWAYS AS IDENTITY` keys; `timestamptz` everywhere (`withTimezone: true` in Drizzle); `created_at` and `updated_at` on mutable tables, with `updated_at` set by trigger; statuses and kinds as `varchar` plus CHECK, never `pgEnum`; vocabularies keyed by an UPPER_SNAKE `code`; junction tables with a composite primary key.
- Drizzle doesn't index foreign keys. Add an index wherever a lookup or a cascade uses one; FKs into vocabularies stay unindexed.
- Extensions, triggers, views and functions live in a hand-written custom migration (`drizzle-kit generate --custom`). Declare the views in the Drizzle schema with `.existing()`, so they are typed but never generated.
- Change the schema only through generated migrations: never `drizzle-kit push`, which skips the custom SQL, and never edit a migration that has already run.
- Never read-then-write counts or averages in app code. Read the views; if they ever need denormalising, use an atomic `UPDATE` or a trigger.

### Ratings and catalogue

- The ranked list sorts by `shrunk_mean` and lists unrated coffees separately. Coffee pages and their structured data show `raw_mean` with its count, e.g. "4,3 (2 hinnangut)".
- Perception sliders are optional, NULL meaning not answered: a five-segment radio group (`RatingSegmentControl`) with nothing selected and a visible clear control (`RatingClearButton`). Never `<input type="range">`, which always submits a value.
- The rating API takes `machineIssues: IssueCode[] | null` (null = skipped, `[]` = no issues). The server writes `had_machine_issues` and the `rating_machine_issue` rows in one transaction.
- GTINs are stored as 14 digits, left-padded with zeros, with the check digit verified in the app. An all-digit search query is a GTIN lookup.

### Languages and SEO

- Estonian is the default locale at `/`; Russian and English come later under `/ru/` and `/en/` (`prefix_except_default`), and until then only the header's language menu names them (`shared/utils/languages.ts`). UI text comes from locale files, never hard-coded in templates.
- Vocabulary codes stored in the database are the i18n keys; never store display labels. Coffee and brand names are never translated. Country names come from `Intl.DisplayNames`; a coffee origin's UN regions come from the locale files (`region.<code>`, named through `originName()`), since Chromium's Intl data names only `419`.
- Coffee pages are `noindex` and left out of the sitemap until their first rating.
- Until launch the whole site is non-indexable, through `NUXT_SITE_INDEXABLE=false` in the server's `.env` (`deploy/compose.yaml` requires the variable). That is the only switch: don't also set `site.indexable` in `nuxt.config.ts`.
- Public URLs never break: an old slug of a published coffee answers with a 301 to the current URL (`coffee_bean_slug_redirect`, maintained by a trigger).

### Code

- TypeScript in strict mode, no `any`.
- Functional style: pure functions, immutable data, composition over classes. Keep side effects at the edges (server handlers, composables, event handlers).
- Vue: Composition API only; type-based `defineProps`, `defineEmits` and `defineModel`; `shallowRef` for primitives; props down, events up; composables return readonly state plus explicit actions.
- Never use `v-html` on user-supplied text (feedback, suggestions, notes).
- Colours, the font and radii are theme tokens in `app/assets/css/main.css` and `app/app.config.ts`. Components use Nuxt UI's semantic classes (`text-muted`, `bg-default`, `border-default`, `text-primary`), never hex values. Light mode only for the MVP (`ui.colorMode: false`).
- Validate every request body, query and route parameter at the API boundary with a schema. `suggestion.details` is a discriminated union on `suggestion_type`.
- Accessible widgets (dropdowns, dialogs, the segment control) come from Nuxt UI. Where it has no matching component (it has no toggle group, which the ranking filter needs, and its radio group can't be cleared by a second tap, which the segment control needs), use the Reka UI primitive it is built on. Never hand-roll them.
- Before building or changing a form, filter, search input or other control, look it up in Modern Web Guidance (`/modern-web-guidance`); `forms`, `accessibility` and `natural-interactions` are its base guides. Its examples are plain HTML: carry over the attributes and behaviour, while the widget itself still comes from Nuxt UI or Reka as above.
- Use Nuxt UI v4 component names: `UFormField`, `UDropdownMenu` and `USwitch`, not the v2 names `UFormGroup`, `UDropdown` and `UToggle`.
- Existing comments may be edited