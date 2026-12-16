import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openScreen, screens, viewports } from './fixtures/screens';

for (const screen of screens) {
  for (const viewport of viewports) {
    test(`${screen} has no serious or critical axe violations at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openScreen(page, screen);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const severe = violations
        .filter(({ impact }) => impact === 'serious' || impact === 'critical')
        .map(({ id, impact, description, nodes }) => ({
          id, impact, description, elements: nodes.map(node => ({ target: node.target, summary: node.failureSummary })),
        }));
      expect(severe).toEqual([]);
    });
  }
}
