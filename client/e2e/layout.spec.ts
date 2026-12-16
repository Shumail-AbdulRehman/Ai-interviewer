import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { openScreen, screens } from './fixtures/screens';
import { assignment, urduAnswer } from './fixtures/vivaData';
import { checkSound, mockVivaSocket } from './fixtures/vivaSocket';
import { setupWorkspace } from './fixtures/workspace';

// 320 is the smallest phone, 901 the first width with the sidebar.
for (const width of [320, 768, 901, 1024, 1366]) {
  test(`no screen is wider than a ${width}px window`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 700 });
    const tooWide: string[] = [];
    for (const screen of screens) {
      const tab = await page.context().newPage();
      await tab.setViewportSize({ width, height: 700 });
      await openScreen(tab, screen);
      const extra = await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (extra > 0) tooWide.push(`${screen}: ${extra}`);
      await tab.close();
    }
    expect(tooWide).toEqual([]);
  });
}

const longQuestion = 'You said that the search stops at an empty slot, so tell me step by step what happens to a key that was pushed further along by a collision when the key in front of it is deleted and its slot is emptied again?';
for (const viewport of [{ width: 1366, height: 650 }, { width: 390, height: 664 }]) {
  test(`a long question and a long Urdu answer stay readable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setupWorkspace(page, 'STUDENT');
    const long = Array(14).fill(urduAnswer).join(' ');
    await mockVivaSocket(page, [{
      onFrame(frame, connection) {
        if (frame.type !== 'hello') return;
        connection.send({ type: 'question', id: 'long', text: longQuestion, final: true });
        connection.send({ type: 'state', value: 'listening' });
        connection.send({ type: 'caption', text: long, final: false });
      },
    }]);
    await page.goto(vivaRoutes.liveInterview(assignment.id));
    await checkSound(page);
    const you = page.getByRole('region', { name: 'You', exact: true });
    await expect(you).toContainText(urduAnswer);
    const buttons = [page.getByRole('button', { name: 'Repeat question' }), page.getByRole('button', { name: 'I need a moment' })];
    for (const button of buttons) await expect(button).toBeInViewport({ ratio: 1 });
    // The answer is longer than its box, and the newest words are the ones in view.
    const box = page.locator('.yo .ans');
    expect(await box.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
    const hidden = () => box.evaluate(element => element.firstElementChild!.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom);
    await expect.poll(hidden).toBeLessThanOrEqual(1);
    // Nothing sits on top of anything else.
    const boxes = await page.evaluate(() => ['.exm .who', '.exm .q', '.yo .who', '.yo .ans', '.yo .ctl'].map(selector => {
      const { top, bottom } = document.querySelector(selector)!.getBoundingClientRect();
      return { selector, top, bottom };
    }));
    const [who, question, youWho, answerText, controls] = boxes;
    expect(who.bottom).toBeLessThanOrEqual(question.top + 1);
    expect(youWho.bottom).toBeLessThanOrEqual(answerText.top + 1);
    expect(answerText.bottom).toBeLessThanOrEqual(controls.top + 1);
  });
}
