import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALGORITHMS } from '../src/core/algorithms';
import { LL_FRAMES } from '../src/core/moves';
import { startTracker } from '../src/core/tracker';
import { caseState } from '../src/core/view';
import { LONG_SCRAMBLE, openWithCube } from './demoCube';
import { setStore } from './setStore';

// Algorithms and scrambles stay on one line: they get smaller instead of wrapping.

/** How a line is drawn: its text size, its lines, and how far it sticks out of its box. */
const measure = (line: Locator) =>
  line.evaluate((box) => {
    const words = document.createRange();
    words.selectNodeContents(box.firstElementChild!);
    const rects = [...words.getClientRects()];
    const middles = rects.map((r) => Math.round((r.top + r.bottom) / 2));
    return {
      size: parseFloat(getComputedStyle(box.firstElementChild!).fontSize),
      lines: new Set(middles).size,
      out: Math.max(...rects.map((r) => r.right)) - box.getBoundingClientRect().right,
    };
  });

async function expectOneLine(line: Locator, text: string, largest: number, smallest: number) {
  await expect(line).toHaveText(text);
  const { size, lines, out } = await measure(line);
  expect(lines, text).toBe(1);
  expect(out, text).toBeLessThanOrEqual(0.5);
  expect(size, text).toBeLessThanOrEqual(largest);
  expect(size, text).toBeGreaterThan(smallest);
}

const showScramble = (page: Page, scramble: string) =>
  setStore(page, '/src/app/timerStore.ts', 'useTimer', { scramble });

for (const [width, height] of [
  [1280, 640],
  [1024, 640],
]) {
  test(`the longest scramble and every PLL are on one line at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openWithCube(page);
    await showScramble(page, LONG_SCRAMBLE);
    await expectOneLine(page.locator('.scramble'), LONG_SCRAMBLE, 60, 16);

    await page.getByRole('button', { name: 'Practice' }).click();
    // The helper has the cube's first state, so it won't replace the ones set below.
    await expect(page.locator('.step-title')).toHaveText('Solved');
    const plls = ALGORITHMS.filter((a) => a.step === 'pll');
    expect(plls).toHaveLength(21);
    for (const { alg, label } of plls) {
      const state = caseState({ pre: 0, alg, frame: LL_FRAMES[0] });
      const tracker = startTracker(state);
      await setStore(page, '/src/app/helperStore.ts', 'useHelper', { tracker });
      await expect(page.locator('.step-title')).toHaveText(`PLL, ${label}`);
      await expectOneLine(page.locator('.step-alg'), alg, 104, 26);
    }
  });
}

test('the scramble shrinks with the window and grows back', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 700 });
  await openWithCube(page);
  await showScramble(page, LONG_SCRAMBLE);
  const scramble = page.locator('.scramble');
  const size = async () => (await measure(scramble)).size;
  const wide = await size();
  const height = (await scramble.boundingBox())!.height;
  await page.setViewportSize({ width: 500, height: 700 });
  await expect.poll(size).toBeLessThan(wide);
  const { lines, out } = await measure(scramble);
  expect(lines).toBe(1);
  expect(out).toBeLessThanOrEqual(0.5);
  // The line keeps its height, so nothing under it moves.
  expect((await scramble.boundingBox())!.height).toBe(height);
  await page.setViewportSize({ width: 1400, height: 700 });
  await expect.poll(size).toBe(wide);
});
