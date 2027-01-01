import { expect, test } from '@playwright/test';
import { scrambledState, toFacelets } from '../src/core/cube';
import { makeSolve } from '../src/data/testSolve.fixture';
import { setStore } from './setStore';

// The Scramble column of the History page: which solves started from the scramble the app gave.

const SCRAMBLE = "R U2 F' L D B2";
const LONG = "B2 D' L F2 D2 B' D2 B' U' R F R B L' U' B D2 R2 F2 L2";
const start = (scramble: string) => toFacelets(scrambledState(scramble));

test('a mark says whether a solve followed the scramble', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 755 });
  await page.goto('/#history');
  await expect(page.locator('.history-table')).toBeVisible();
  const newest = [
    { scramble: SCRAMBLE, startFacelets: start(SCRAMBLE) },
    { scramble: LONG, startFacelets: start(SCRAMBLE) },
    { scramble: SCRAMBLE, startFacelets: null },
  ];
  const solves = Array.from({ length: 5000 }, (_, i) => ({
    ...makeSolve(Date.parse('2026-12-31T12:00:00'), newest[i % 3]),
    id: 5000 - i,
  }));
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { solves });

  const marks = page.locator('.solve-tr').getByRole('img');
  await expect(marks).toHaveCount(100);
  const texts = [
    ['✓', 'Followed the given scramble'],
    ['✕', "Didn't follow the given scramble"],
    ['—', 'Not known if it followed the scramble'],
  ];
  for (const [i, [mark, text]] of texts.entries()) {
    await expect(marks.nth(i)).toHaveText(mark);
    await expect(marks.nth(i)).toHaveAccessibleName(text);
    await expect(marks.nth(i).locator('..')).toHaveAttribute('title', text);
  }
  const help = page.getByRole('columnheader', { name: /^Scramble/ }).locator('.help');
  await expect(help).toHaveAttribute('title', /^A check means the solve started from the scramble/);

  // The open row says it too, only when the scramble wasn't followed.
  const label = page.locator('.details-end > .details-name');
  await page.getByRole('button', { name: 'Details of solve 5000' }).click();
  await expect(label).toHaveText('Scramble');
  await page.getByRole('button', { name: 'Details of solve 4999' }).click();
  await expect(label).toHaveText('Scramble, not followed');
  for (const width of [1440, 1024, 760]) {
    await page.setViewportSize({ width, height: 755 });
    const wide = () =>
      page.locator('.history-table-scroll').evaluate((box) => box.scrollWidth - box.clientWidth);
    await expect.poll(wide, `${width}`).toBe(0);
    await expect(label, `${width}`).toBeInViewport();
  }
  await page.locator('.history-table-scroll').evaluate((box) => box.scrollTo(0, box.scrollHeight));
  await expect(page.locator('.solve-tr')).toHaveCount(200);
});
