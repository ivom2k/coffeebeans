import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup } from '@nuxt/test-utils/e2e';
import { createEvent, sealSession } from 'h3';

// The app built for production and run against the test database, for the tests that need a
// running server: routes.test.ts over HTTP, pages.browser.ts in a browser.

export const rootDir = fileURLToPath(new URL('../..', import.meta.url));

// The test server gets its own session password, so CI needs no secret; the cookies are sealed
// with it. nuxt-session is nuxt-auth-utils' cookie name, which the session middleware reads too.
const sessionPassword = `test-only-session-password-${randomUUID()}`;
export const sessionCookie = 'nuxt-session';
// The same for the key of the address hash stored with anonymous feedback.
const ipHmacKey = `test-only-ip-hmac-key-${randomUUID()}`;

// Uploaded photos land here instead of the repository's media/, and the suggestion photos in a
// folder of their own, as in production.
export const mediaDir = mkdtempSync(join(tmpdir(), 'kohvioad-test-media-'));
export const privateMediaDir = mkdtempSync(join(tmpdir(), 'kohvioad-test-private-'));
export const removeMediaDirs = async () => {
  await rm(mediaDir, { recursive: true, force: true });
  await rm(privateMediaDir, { recursive: true, force: true });
};

// The value of the cookie a sign-in sets, sealed the way nuxt-auth-utils seals it.
export const sealedSession = async (userId: number): Promise<string> => {
  const request = new IncomingMessage(new Socket());
  const event = createEvent(request, new ServerResponse(request));
  event.context.sessions = {
    [sessionCookie]: { id: randomUUID(), createdAt: Date.now(), data: { user: {}, secure: { userId } } },
  };
  return sealSession(event, { name: sessionCookie, password: sessionPassword, maxAge: 60 * 60 });
};

// Builds and starts it. Call it inside a describe: it registers Vitest hooks.
//
// vitest.config.ts loads .env, so without the overrides the server would connect to the
// development database and write photos into the repository. NUXT_TRUST_PROXY as in
// deploy/compose.yaml: the address comes from X-Forwarded-For, and a request without the header
// counts by its connection.
export const setupBuiltApp = () => setup({
  rootDir,
  server: true,
  build: true,
  // The build and the server's start, which took four minutes on a throttled laptop against the
  // library's 240-second default for Windows. A build that hangs still fails, only later.
  setupTimeout: 10 * 60_000,
  // The test build lives in a temporary folder but would write the editor's server tsconfig
  // (.nuxt/tsconfig.server.json) pointing into it; once the folder is removed, the editor no
  // longer knows Nitro's auto-imports in any server file. The build itself never reads it.
  nuxtConfig: { nitro: { typescript: { generateTsConfig: false } } },
  env: {
    NUXT_DATABASE_URL: process.env.TEST_DATABASE_URL,
    NUXT_SESSION_PASSWORD: sessionPassword,
    NUXT_IP_HMAC_KEY: ipHmacKey,
    NUXT_MEDIA_DIR: mediaDir,
    NUXT_PRIVATE_MEDIA_DIR: privateMediaDir,
    NUXT_TRUST_PROXY: 'true',
  },
});
