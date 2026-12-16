import { expect, test } from '@playwright/test';
import { openScreen, screens, viewports } from './fixtures/screens';

for (const screen of screens) {
  for (const viewport of viewports) {
    test(`${screen} looks the same at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openScreen(page, screen);
      await page.evaluate(async () => { await document.fonts.ready; });
      await expect(page).toHaveScreenshot(`${screen}-${viewport.width}.png`, {
        fullPage: true, animations: 'disabled', mask: [page.getByRole('meter')], maskColor: '#c6cbd4',
      });
    });
  }
}
