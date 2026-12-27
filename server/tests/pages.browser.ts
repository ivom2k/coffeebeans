import { url } from '@nuxt/test-utils/e2e';
import { chromium, firefox, webkit, type Browser, type BrowserContextOptions, type BrowserType, type Locator, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appUser, brand, coffeeBean, rating } from '../db/schema/index.ts';
import { closeTestDb, committedDb, createBrand, createCoffee, createUser } from '../db/tests/helpers.ts';
import { removeMediaDirs, sealedSession, sessionCookie, setupBuiltApp } from './builtApp.ts';

// The built app in real browsers (`npm run test:browser`): the few things only a browser shows,
// and the one flow the site exists for. Kept few on purpose, since every CI run fetches the
// browsers and waits for them (decisions log §7); a change to a page gets its own checks by hand.
//
// CI runs Chromium and WebKit, the two engines phones have. Firefox runs here too, on Ivo's machine.
const engines = process.env.CI ? { chromium, webkit } : { chromium, firefox, webkit };

const phone = { width: 390, height: 700 };
const narrowPhone = { width: 320, height: 700 };

// How long a page may take over one step. Ample for a busy CI machine; a pass never waits for it.
const patience = { timeout: 15_000 };

// Playwright's own message names the `playwright` package, whose newest browsers may not be the
// ones this version of playwright-core drives.
const launch = async (name: string, engine: BrowserType): Promise<Browser> => {
  try {
    return await engine.launch();
  } catch (cause) {
    throw new Error(`${name} didn't start. If it isn't installed: npx playwright-core install ${name}`, { cause });
  }
};

// Each engine rates a coffee of its own, so that each adds the first rating.
const createRatingFixture = async (name: string) => {
  const user = await createUser(committedDb);
  const { id: brandId } = await createBrand(committedDb, { name: `Proovi Röst ${name}` });
  const coffee = await createCoffee(committedDb, { brandId, name: 'Hommik', slug: `proovi-rost-${name}` });
  return { userId: user.id, coffeePath: `/kohv/${coffee.slug}` };
};

// The server's HTML shows a button or link before Vue has attached its click. A key pressed in
// between is lost, and a link loads a whole new page, which hides what only in-app navigation
// gets wrong. Vue keeps an element's listeners on the element, under a symbol of this name.
const interactive = async (control: Locator) => {
  await expect.poll(
    () => control.evaluate(element => Object.getOwnPropertySymbols(element).some(key => key.description === '_vei')),
    patience,
  ).toBe(true);
  return control;
};

const focusedText = (page: Page) => page.locator(':focus').innerText();

describe('pages in a browser', async () => {
  // The server committed these rows, and a plain `npx vitest` runs the other tests after this file:
  // they expect to own every rating, and create users and brands under the same names.
  afterAll(async () => {
    await committedDb.delete(rating);
    await committedDb.delete(appUser);
    await committedDb.delete(coffeeBean);
    await committedDb.delete(brand);
    await closeTestDb();
    await removeMediaDirs();
  });

  await setupBuiltApp();

  describe.each(Object.entries(engines))('%s', (name, engine) => {
    let browser: Browser;
    let fixture: Awaited<ReturnType<typeof createRatingFixture>>;

    beforeAll(async () => {
      fixture = await createRatingFixture(name);
      browser = await launch(name, engine);
    });
    afterAll(async () => {
      await browser?.close();
    });

    // A visitor of their own for each page: no cookie or cache is left from another test.
    const open = async (path: string, { userId, ...options }: BrowserContextOptions & { userId?: number } = {}) => {
      const context = await browser.newContext({ viewport: phone, ...options });
      if (userId !== undefined) {
        await context.addCookies([{ name: sessionCookie, value: await sealedSession(userId), url: url('/') }]);
      }
      const page = await context.newPage();
      page.setDefaultTimeout(patience.timeout);
      const response = await page.goto(url(path));
      return { page, status: response?.status() };
    };

    it.each([
      { visitor: 'signed out', signedIn: false },
      { visitor: 'signed in', signedIn: true },
    ])('Should_FitTheHeader_When_ThePhoneIs320PxWide ($visitor)', async ({ signedIn }) => {
      const { page } = await open('/', { viewport: narrowPhone, userId: signedIn ? fixture.userId : undefined });
      const header = page.locator('header');
      // Renders only in the browser, once the session check has answered.
      const account = signedIn
        ? header.getByRole('link', { name: 'Minu konto' })
        : header.getByRole('button', { name: 'Logi sisse' });
      await account.waitFor();

      const boxes = await Promise.all((await header.locator('a, button').all()).map(control => control.boundingBox()));
      const edges = boxes
        .map(box => (box === null ? { left: NaN, right: NaN } : { left: box.x, right: box.x + box.width }))
        .toSorted((a, b) => a.left - b.left);
      const gaps = edges.slice(1).map((edge, index) => edge.left - (edges[index]?.right ?? NaN));

      expect(edges).toHaveLength(3);
      expect(edges[0]?.left).toBeGreaterThanOrEqual(0);
      expect(edges[2]?.right).toBeLessThanOrEqual(narrowPhone.width);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
      // Not exactly the width: a scrollbar that takes up room makes it less.
      expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(narrowPhone.width);
    });

    it('Should_WorkByKeyboardAndCloseOnBack_When_TheLanguageListOpens', async () => {
      const { page } = await open('/');
      const link = await interactive(page.getByRole('link', { name: 'Ei leidnud oma kohvi?' }));
      await link.click();
      await page.waitForURL('**/soovita');
      const button = await interactive(page.getByRole('button', { name: 'ET, keel: Eesti' }));
      const list = page.getByRole('dialog');

      await button.press('Enter');
      await list.waitFor();
      await expect.poll(() => focusedText(page), patience).toBe('Eesti');

      await page.keyboard.press('Escape');
      await list.waitFor({ state: 'detached' });
      await expect.poll(() => page.locator(':focus').getAttribute('aria-label'), patience).toBe('ET, keel: Eesti');

      await button.press('Enter');
      await list.waitFor();
      await page.goBack();
      await page.getByRole('heading', { name: 'Pingerida' }).waitFor();
      await list.waitFor({ state: 'detached' });
    });

    it('Should_SaveARatingAndShowItToEveryone_When_AUserRatesACoffee', async () => {
      const note = `Jahvatus 8, ${name}`;
      const { page } = await open(fixture.coffeePath, { userId: fixture.userId });

      await page.getByRole('link', { name: 'Hinda' }).first().click();
      await page.getByRole('radiogroup', { name: 'Sinu hinne' }).getByRole('radio', { name: '4' }).click();
      await page.getByRole('textbox', { name: 'Privaatne märkus' }).fill(note);
      await page.getByRole('button', { name: 'Salvesta hinnang' }).click();

      const ownRating = page.getByRole('region', { name: 'Sinu hinnang' });
      await ownRating.waitFor();
      expect(new URL(page.url()).pathname).toBe(fixture.coffeePath);
      // From the server this time, not from what the form left in the page.
      await page.reload();
      await ownRating.getByText('4 / 5').waitFor();
      await ownRating.getByText(note).waitFor();

      const { page: visitorPage } = await open(fixture.coffeePath);
      await visitorPage.getByText('1 hinnang').first().waitFor();
      expect(await visitorPage.content()).not.toContain(note);
    });

    it('Should_ShowAHeadingAndAWayHome_When_APageIsMissingAndJavaScriptHasNotRun', async () => {
      const { page, status } = await open('/kohv/pole-olemas', { javaScriptEnabled: false });

      expect(status).toBe(404);
      expect(await page.getByRole('heading', { level: 1 }).innerText()).toBe('Lehte ei leitud');
      await page.getByRole('link', { name: 'Avalehele' }).click();
      await page.getByRole('heading', { name: 'Pingerida' }).waitFor();
    });
  });
});
