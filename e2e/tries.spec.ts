import { expect, test, type Page } from '@playwright/test';
import { CROSS, F2L, OLL, PLL } from '../src/core/knownSolve.fixture';
import { openWithCube, play, startSolve } from './demoCube';
import { expectSolves } from './timerPage';

// Every try during a solve and in Last solve: after an algorithm goes wrong, the steps you redo.

/** Leaves the algorithm after three turns, takes pairs out and puts them back another way. */
const SLIP = "L D L' D' F D' F' D R D2 R' D' F D' F' D R D' R' L D' L'";

const undo = (alg: string) =>
  alg
    .split(' ')
    .reverse()
    .map((t) => (t.endsWith("'") ? t[0] : t.endsWith('2') ? t : `${t}'`))
    .join(' ');

const WIDTHS = [1440, 1280, 1024, 760];

/** What sticks out of the window (under 1280 px it may scroll down), and the texts that are cut off. */
const problems = (page: Page, boxes: string) =>
  page.evaluate((boxes) => {
    const { scrollHeight, scrollWidth } = document.documentElement;
    return {
      down: innerWidth >= 1280 ? scrollHeight - innerHeight : 0,
      right: scrollWidth - innerWidth,
      cut: [...document.querySelectorAll(boxes)]
        .filter((box) => box.scrollWidth > box.clientWidth)
        .map((box) => box.textContent),
    };
  }, boxes);
const NONE = { down: 0, right: 0, cut: [] };

for (const mistakes of [1, 4]) {
  test(`${mistakes} mistake(s): a box and a row for each try`, async ({ page }) => {
    const before = [CROSS, F2L, ...Array(mistakes).fill(SLIP)].join(' ');
    await page.setViewportSize({ width: 1280, height: 640 });
    await openWithCube(page, undo(`${before} ${OLL} ${PLL}`));
    await startSolve(page);
    const stages = page.locator('.stage');

    // The mistake shows when F2L is solved again, not before.
    await play(page, [CROSS, F2L, SLIP.split(' ').slice(0, -1).join(' ')].join(' '), 30);
    await expect(stages).toHaveCount(4);
    await expect(page.locator('.stage-mistake')).toHaveCount(0);
    await play(page, before.split(' ').slice(25).join(' '), 30);
    await expect(page.locator('.stage-mistake')).toHaveCount(mistakes);
    await play(page, OLL.split(' ').slice(0, 3).join(' '), 30);
    const names = await stages.locator('.stage-box > span:first-child').allInnerTexts();
    expect(names.slice(0, 4)).toEqual(['Cross', 'F2L', 'OLL', 'F2L']);
    expect(names.slice(-2)).toEqual(['OLL', 'PLL']);
    await expect(page.locator('.stage-mistake .split-part').first()).toHaveText('mistake');
    // Only the step you are on shows its parts.
    await expect(page.locator('.split-part-name')).toHaveText(['Edges', 'Corners']);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 640 });
      await expect.poll(() => problems(page, '.stage-box, .split-part'), `${width}`).toEqual(NONE);
      const tops = await stages.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top));
      expect(new Set(tops).size, `${width}`).toBe(names.length > 7 ? 2 : 1);
    }

    await play(page, `${OLL.split(' ').slice(3).join(' ')} ${PLL}`, 30);
    await expectSolves(page, 1);
    const last = page.locator('.last-solve');
    await expect(last.locator('.stage-bar-box > strong:first-child')).toHaveText(names);
    await expect(last.locator('.stage-bar-box .mistake-text')).toHaveCount(mistakes);
    // The tries add up to the whole time; each is rounded down.
    const times = await last.locator('.stage-row-time').allInnerTexts();
    const sum = times.reduce((ms, time) => ms + (Number(time) || 0), 0);
    const total = Number(await page.locator('.digits').innerText());
    expect(sum).toBeLessThan(total + 0.01);
    expect(sum).toBeGreaterThan(total - 0.01 * (times.length + 1));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 640 });
      await expect
        .poll(() => problems(page, '.stage-bar-box, .last-solve .split-part'), `${width}`)
        .toEqual(NONE);
    }
  });
}
