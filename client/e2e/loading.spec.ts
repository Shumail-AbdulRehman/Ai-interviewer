import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { screenRoutes, viewports } from './fixtures/screens';
import { studentTerm } from './fixtures/courseData';
import { openTime, preparation } from './fixtures/vivaData';
import { setupWorkspace } from './fixtures/workspace';

const waiting = ['courses', 'course', 'assignments', 'students', 'create', 'preparing', 'results', 'report', 'topics', 'student-home', 'student-course', 'get-ready'] as const;

/** Keeps the answers to these requests until released. */
async function hold(page: Page, held: (path: string) => boolean) {
  let release = () => {};
  const released = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname.startsWith('/api/') && held(url.pathname), async route => {
    await released;
    await route.fallback();
  });
  return release;
}

for (const viewport of viewports) {
  for (const screen of waiting) {
    test(`${screen} shows its outline while it loads at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.clock.setFixedTime(openTime);
      const { role, path, heading } = screenRoutes[screen];
      await setupWorkspace(page, role, { interviews: () => studentTerm, ...(screen === 'preparing' && { initialPreparation: preparation('MAKE_AUDIO'), preparationPolls: [] }) });
      let account = false;
      const releaseAccount = await hold(page, name => { account ||= name === '/api/user/me'; return name === '/api/user/me'; });
      const releaseData = await hold(page, name => name !== '/api/user/me');
      await page.goto(path);

      const main = page.locator('main[aria-busy=true]');
      const check = async (moment: string) => {
        await expect(main).toBeVisible();
        await expect(page.getByText(/Opening your account|Loading…/)).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/${screen}-${moment}-${viewport.width}.png` });
      };
      await expect.poll(() => account).toBe(true);
      await check('account');
      const before = await main.boundingBox();
      releaseAccount();
      if (screen !== 'get-ready') await expect(page.locator(viewport.width > 900 ? '.acct' : '.mm').first()).toBeVisible();
      await check('data');
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
      // The page stays where its outline was.
      const during = await main.boundingBox();
      expect(during!.x).toBe(before!.x);
      // On a phone the open course adds a row of tabs.
      if (viewport.width > 900 || ['courses', 'student-home', 'get-ready'].includes(screen)) expect(during!.y).toBe(before!.y);

      releaseData();
      await expect(page.getByRole('heading', { name: heading, level: 1, exact: true })).toBeVisible();
      await expect(main).toHaveCount(0);
    });
  }
}
