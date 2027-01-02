import { expect, test, type Page } from '@playwright/test';
import { LONG_SCRAMBLE, collectErrors, openWithCube, play, startSolve } from './demoCube';
import { setStore } from './setStore';

// Following the scramble on the timer page: green turns, and a wrong turn with its undo.

const SCRAMBLE = "R2 U F' L D2 B R' U2";
const green = (page: Page) => page.locator('.scramble-done');
const next = (page: Page) => page.locator('.scramble-next');
const wrong = (page: Page) => page.locator('.scramble-card').getByRole('alert');
const right = (page: Page) => page.getByRole('status').getByText('Scrambled correctly');
const setScramble = (page: Page, scramble: string | null) =>
  setStore(page, '/src/app/timerStore.ts', 'useTimer', { scramble });
const textSize = (page: Page) =>
  page.locator('.scramble > span').evaluate((el) => getComputedStyle(el).fontSize);

test('finished scramble turns are green, and a wrong turn says how to undo it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const errors = collectErrors(page);
  await openWithCube(page);
  await setScramble(page, SCRAMBLE);
  await expect(next(page)).toHaveText('R2');
  await expect(green(page)).toHaveCount(0);

  // A wrong first turn says nothing.
  await play(page, 'F');
  await expect(next(page)).toHaveCount(0);
  await expect(wrong(page)).toHaveCount(0);
  await play(page, "F'");

  await play(page, 'R');
  await expect(next(page)).toHaveText('R2');
  await play(page, 'R U');
  await expect(green(page)).toHaveText(['R2', 'U']);
  await expect(next(page)).toHaveText("F'");
  await expect(green(page).first()).toHaveCSS('color', 'rgb(88, 214, 127)');

  const card = page.locator('.scramble-card');
  const before = await card.boundingBox();
  await play(page, 'R');
  await expect(wrong(page)).toHaveText("Wrong turn, undo with R'");
  await expect(green(page)).toHaveCount(2);
  await expect(next(page)).toHaveCount(0);
  expect(await card.boundingBox()).toEqual(before);
  await play(page, "R'");
  await expect(wrong(page)).toHaveCount(0);
  await expect(next(page)).toHaveText("F'");

  await page.getByRole('button', { name: 'Light' }).click();
  await expect(green(page).first()).toHaveCSS('color', 'rgb(17, 118, 58)');

  await play(page, "F' L D2 B R' U2");
  await expect(green(page)).toHaveCount(8);
  await expect(right(page)).toHaveCSS('color', 'rgb(17, 118, 58)');

  // The cube goes to sleep and comes back: your place isn't lost.
  await page.evaluate(() => window.demoCube!.sleep(1));
  await expect(green(page)).toHaveCount(0);
  await expect(green(page)).toHaveCount(8, { timeout: 30_000 });

  // A new scramble starts from the cube as it is, and one that is being made has no colors.
  await setScramble(page, null);
  await expect(page.locator('.scramble')).toHaveText('Generating scramble…');
  await setScramble(page, "L' U");
  await expect(page.locator('.scramble')).toHaveText("L' U");
  await expect(green(page).or(next(page)).or(wrong(page))).toHaveCount(0);
  await play(page, "U2 R B' D2 L' F U' R2");
  await expect(next(page)).toHaveText("L'");

  // Nothing is colored while the timer runs.
  await play(page, "L'");
  await expect(green(page)).toHaveCount(1);
  await startSolve(page);
  await page.keyboard.press('Escape');
  await expect(green(page)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the colors can be turned off, and the scramble keeps its size', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await openWithCube(page);
  await setScramble(page, LONG_SCRAMBLE);
  const size = await textSize(page);
  await play(page, "D2 B' U2");
  await expect(green(page)).toHaveCount(3);
  expect(await textSize(page)).toBe(size);
  const card = page.locator('.scramble-card');
  const before = await card.boundingBox();
  await play(page, 'F2 R2 F2 R2 F2 R2 F2 R2', 20);
  await expect(wrong(page)).toHaveText('Wrong turn, undo with R2 F2 R2 F2 R2 F2 R2 F2');
  // The most turns there can be: still no taller.
  expect(await card.boundingBox()).toEqual(before);

  await page.getByRole('link', { name: 'Settings' }).click();
  const setting = page.getByRole('group', { name: 'Color the scramble as you go' });
  await setting.getByRole('button', { name: 'Off' }).click();
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(green(page).or(next(page)).or(wrong(page))).toHaveCount(0);
  // "Scrambled correctly" stays.
  await setScramble(page, "D2 B' U2 F2 R2 F2 R2 F2 R2 F2 R2");
  await expect(right(page)).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(setting.getByRole('button', { name: 'Off' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
