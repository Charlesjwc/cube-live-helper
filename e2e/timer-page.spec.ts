import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSolve } from '../src/data/testSolve.fixture';
import { setStore } from './setStore';
import { expectSolves, rows, waitForScramble } from './timerPage';

// The timer page between solves: the connect card, the last solve and the newest ones, and that
// everything fits in the window.

const SCRAMBLE = "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2";
const SOLUTION = "F2 L D L' L D L' D L D2 L' L D L' D' L' F L2 D' L' D' L D L' F'";
/** As long as a scramble gets. */
const LONG_SCRAMBLE = Array.from({ length: 22 }, (_, i) => ['D2', "B'", 'U2'][i % 3]).join(' ');

const connectCard = (page: Page) => page.locator('.connect-card');
const digits = (page: Page) => page.locator('.digits');

async function startSolve(page: Page) {
  await waitForScramble(page);
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
}

const overflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollHeight, scrollWidth } = document.documentElement;
    return { height: scrollHeight - innerHeight, width: scrollWidth - innerWidth };
  });

/** How much of its box's width the text fills: 1 is all of it. */
const filled = (box: Locator) =>
  box.evaluate((el) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    return words.getBoundingClientRect().width / el.getBoundingClientRect().width;
  });

test('without Web Bluetooth the card says which browser to use', async ({ page }) => {
  await page.addInitScript(() => {
    delete (Navigator.prototype as { bluetooth?: unknown }).bluetooth;
  });
  await page.goto('/');
  await expect(connectCard(page)).toContainText('Open this page in Chrome or Edge on a computer.');
  await expect(connectCard(page).getByRole('button')).toHaveCount(0);
  await expect(connectCard(page)).toContainText('You can still time solves with the space bar.');
});

test('the page before the cube, after a solve without it, and after one with it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await waitForScramble(page);
  await expect(connectCard(page).locator('li')).toHaveCount(3);
  await expect(digits(page)).toHaveCount(0);
  await expect(page.locator('.timer-side')).toHaveText('Your solves appear here.');
  expect(await overflow(page)).toEqual({ height: 0, width: 0 });

  for (const [width, height] of [
    [1366, 650],
    [1280, 840],
    [1024, 640],
    [920, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => overflow(page), `${width}`).toEqual({ height: 0, width: 0 });
    // The picture keeps its size, and the text room.
    const { width: picture } = (await page.locator('.scramble-picture').boundingBox())!;
    expect(picture).toBeGreaterThanOrEqual(150);
  }

  // Holding space shows the digits; letting go too early brings the card back.
  await page.keyboard.down('Space');
  await expect(digits(page)).toHaveText('0.00');
  await expect(connectCard(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  await expect(connectCard(page)).toBeVisible();

  for (const count of [1, 2]) {
    await startSolve(page);
    await page.keyboard.press('Space');
    await expectSolves(page, count);
  }
  await expect(connectCard(page)).toHaveCount(0);
  await expect(digits(page)).toHaveText(await rows(page).first().locator('.time').innerText());
  await expect(page.getByRole('button', { name: 'Practice' })).toBeDisabled(); // it needs a cube
  await expect(page.locator('.last-solve')).toContainText('No cube: total time only');

  // The card again after a reload, and its button connects.
  await page.reload();
  await page.evaluate(() => window.demoCube!.pause());
  await connectCard(page).getByRole('button', { name: 'Connect' }).click();
  await expect(digits(page)).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  await page.evaluate((alg) => window.demoCube!.play(alg, 20), SCRAMBLE);
  await startSolve(page);
  await page.evaluate((alg) => window.demoCube!.play(alg, 40), SOLUTION);
  await expectSolves(page, 3);
  await waitForScramble(page);
  await expect(page.locator('.stage-row')).toHaveCount(4);
  await expect(page.locator('.averages dt')).toHaveText(['Best', 'ao5', 'ao12']);
  await expect(page.locator('.averages dd')).toHaveText([/^\d+\.\d\d$/, '—', '—']);

  // Everything fits, with the longest scramble and all three solves.
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { scramble: LONG_SCRAMBLE });
  for (const [width, height] of [
    [1280, 640],
    [1366, 650],
    [1280, 840],
    [920, 840],
    [1024, 640],
  ]) {
    await page.setViewportSize({ width, height });
    // The scramble fits itself just after the window changes.
    const size = `${width}×${height}`;
    await expect.poll(() => overflow(page), size).toEqual({ height: 0, width: 0 });
    await expect(rows(page)).toHaveCount(3);
    await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  }

  // A narrow window: the time and the scramble get the full width.
  await page.setViewportSize({ width: 760, height: 1000 });
  for (const text of ['36.47', '1:02.15', '1:02.15+', 'DNF(1:02.15)']) {
    await setTime(page, text);
    await expect(digits(page)).toHaveText(text);
    expect(await filled(page.locator('.digits-box')), text).toBeGreaterThan(0.85);
    expect(await filled(page.locator('.digits-box')), text).toBeLessThanOrEqual(1);
  }
  const scramble = page.locator('.scramble');
  await expect.poll(() => filled(scramble)).toBeGreaterThan(0.85);
  expect(await filled(scramble)).toBeLessThanOrEqual(1.001);
  expect((await overflow(page)).width).toBe(0);
  // Narrower still: the two cubes go under the buttons.
  await page.setViewportSize({ width: 500, height: 900 });
  await expect.poll(async () => (await overflow(page)).width).toBe(0);
  const top = async (box: Locator) => (await box.boundingBox())!.y;
  expect(await top(page.locator('.your-cube'))).toBeGreaterThan(
    await top(page.locator('.switches')),
  );

  // Review opens the last solve.
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('heading', { name: 'Solve #3' })).toBeVisible();
});

test('Last solve shows the pairs you did when F2L was not finished', async ({ page }) => {
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await connectCard(page).getByRole('button', { name: 'Connect' }).click();
  await expect(digits(page)).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  await page.evaluate((alg) => window.demoCube!.play(alg, 20), SCRAMBLE);
  await startSolve(page);
  // The cross, which comes with three pairs.
  await page.evaluate((turn) => window.demoCube!.play(turn, 20), SOLUTION.split(' ')[0]);
  await page.keyboard.press('Space');
  await expectSolves(page, 1);
  await expect(page.locator('.stage-row-time').nth(1)).toHaveText('—');
  await expect(page.locator('.split-part')).toHaveText(['1 skip', '2 skip', '3 skip', '4 —']);
});

test('the picture of the scramble, and "Scrambled correctly" when your cube is like it', async ({
  page,
}) => {
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  const picture = page.getByRole('img', { name: 'The cube after the scramble, all six sides' });
  const right = page.getByRole('status').getByText('Scrambled correctly');
  const colors = () =>
    picture
      .locator('rect')
      .evaluateAll((all) => all.map((sticker) => sticker.getAttribute('data-color')).join(''));
  const play = (alg: string) => page.evaluate((a) => window.demoCube!.play(a, 20), alg);

  // Without a cube it is in the connect card.
  await waitForScramble(page);
  await expect(connectCard(page).locator(picture)).toBeVisible();
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { scramble: null });
  await expect.poll(colors).toBe('grey'.repeat(54));
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { scramble: 'R U' });
  // Worked out by hand: the front's right side is yellow, and its top row came from the right.
  await expect.poll(async () => (await colors()).slice(18, 27)).toBe('RRRFFDFFD');

  await connectCard(page).getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByText('Your cube', { exact: true })).toBeVisible();
  await expect(right).toHaveCount(0);
  await play('R U');
  await expect(right).toBeVisible();
  await play('F');
  await expect(right).toHaveCount(0);
  await play("F'");
  await expect(right).toBeVisible();

  // While reconnecting, the cube stays but nothing is said.
  await page.evaluate(() => window.demoCube!.sleep(2));
  await expect(page.getByRole('button', { name: 'Reconnecting…' })).toBeVisible();
  await expect(right).toHaveCount(0);
  await expect(page.locator('.your-cube')).toBeVisible();
  await expect(right).toBeVisible({ timeout: 30_000 });

  // Turned off, only the picture goes, also after a reload.
  await page.getByRole('link', { name: 'Settings' }).click();
  const setting = page.getByRole('group', { name: 'Scramble picture' });
  await setting.getByRole('button', { name: 'Off' }).click();
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(right).toBeVisible();
  await expect(picture).toHaveCount(0);
  await page.reload();
  await expect(connectCard(page)).toBeVisible();
  await expect(picture).toHaveCount(0);
});

test('the button to all solves says 99+ from 100 solves', async ({ page }) => {
  await page.goto('/');
  await waitForScramble(page);
  const all = page.locator('.recent-solves .card-head button');
  for (const [count, text] of [
    [99, 'All 99'],
    [100, 'All 99+'],
  ] as const) {
    const solves = Array.from({ length: count }, (_, i) => ({ ...makeSolve(0), id: count - i }));
    await setStore(page, '/src/app/timerStore.ts', 'useTimer', { solves });
    await expect(all).toHaveText(text);
  }
});

/** Shows this last result, such as "1:02.15+". */
function setTime(page: Page, text: string) {
  const [, minutes = '0', seconds] = /(?:(\d+):)?(\d+\.\d+)/.exec(text)!;
  const penalty = { plus2s: text.endsWith('+') ? 1 : 0, dnf: text.startsWith('DNF') };
  const timeMs = Math.round((Number(minutes) * 60 + Number(seconds)) * 1000);
  const last = { timeMs: timeMs - 2000 * penalty.plus2s, penalty };
  return setStore(page, '/src/app/timerStore.ts', 'useTimer', { timer: { type: 'idle', last } });
}
