import { expect, test, type Page } from '@playwright/test';
import { makeSolve } from '../src/data/testSolve.fixture';
import { setStore } from './setStore';
import { expectSolves, waitForScramble } from './timerPage';

// The page of one solve: its steps, the penalty, copying and deleting, and solves that miss
// something.

const SCRAMBLE = "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2";
/** The known solve with a wrong turn (B, undone) in its Sune. */
const SOLUTION = "F2 L D L' L B B' D L' D L D2 L' L D L' D' L' F L2 D' L' D' L D L' F'";

const step = (page: Page) => page.locator('.review-step');
const row = (page: Page, name: string) =>
  page.locator('.review-row').filter({ hasText: new RegExp(`^${name}`) });
const heading = (page: Page) => page.getByRole('heading', { name: /^Solve #/ });

/** Does the known solve with the simulated cube, and opens its page. */
async function openSolve(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  await waitForScramble(page);
  await page.evaluate((alg) => window.demoCube!.play(alg, 20), SCRAMBLE);
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
  await page.evaluate((alg) => window.demoCube!.play(alg, 50), SOLUTION);
  await expectSolves(page, 1);
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(heading(page)).toHaveText('Solve #1');
  return errors;
}

test('the solve page opens on the first mistake, and shows each step', async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 755 });
  const errors = await openSolve(page);

  await expect(page.locator('.review-row > span:first-child')).toHaveText([
    'Cross',
    'F2L',
    /^Pair 1, /,
    /^Pair 2, /,
    /^Pair 3, /,
    'Pair 4, green-orange',
    'OLL',
    'Edges',
    'Corners',
    'PLL',
  ]);
  const chosen = page.locator('.review-row[aria-current=step]');
  await expect(chosen).toContainText('Corners1 wrong turn');
  await expect(step(page).getByRole('heading')).toHaveText('OLL corners');
  await expect(step(page).locator('.review-verdict')).toHaveText('1 wrong turn');
  // Only the algorithm, until your own moves are asked for.
  await expect(step(page).locator('.review-line')).toHaveText([/^Standard\s*R/]);
  await page.getByRole('button', { name: 'Details' }).click();
  await expect(step(page).locator('.review-line')).toHaveCount(2);

  await row(page, 'Cross').click();
  await expect(chosen).toHaveText(/^Cross/);
  await expect(step(page).locator('.review-line > p:first-child')).toHaveText([
    'Shortest, 1 move',
    'Yours, 1 move',
  ]);
  await expect(step(page).locator('.review-verdict')).toHaveText('As short as possible');
  await expect(step(page).getByRole('img')).toBeVisible();

  await row(page, 'F2L').click();
  await expect(step(page).locator('.review-parts tr')).toHaveCount(4);
  await row(page, 'Pair 1').click();
  await expect(step(page)).toContainText('Already in when the cross was done');
  await row(page, 'Pair 4').click();
  await expect(step(page).locator('.review-line')).toHaveText([
    /^Standard, 3 moves\s*R U R'$/,
    /^Yours, 3 moves\s*R U R'$/,
  ]);
  await row(page, 'Edges').click();
  await expect(step(page).locator('.review-verdict')).toHaveText('Skipped');
  await expect(step(page).getByRole('img')).toHaveCount(0);
  await row(page, 'PLL').click();
  await expect(step(page).locator('.review-verdict')).toHaveText('Right');

  // Everything fits in a laptop's window, and nothing is cut off in a narrow one.
  const overflow = () =>
    page.evaluate(() => {
      const { scrollHeight, scrollWidth } = document.documentElement;
      return { height: scrollHeight - innerHeight, width: scrollWidth - innerWidth };
    });
  expect(await overflow()).toEqual({ height: 0, width: 0 });
  await page.setViewportSize({ width: 600, height: 800 });
  await expect.poll(async () => (await overflow()).width).toBe(0);

  await page.getByText('All turns').click();
  await expect(page.locator('.all-turns p')).toHaveText(/^F2 L D/);

  // A reload stays on this solve, and Esc goes to the history.
  await page.reload();
  await expect(heading(page)).toHaveText('Solve #1');
  await expect(page.getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page');
  // Straight from there, the other pages open too.
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.locator('.settings')).toBeVisible();
  await page.goBack();
  await expect(heading(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.history-table')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the penalty, copying and deleting on the solve page', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openSolve(page);
  const result = page.locator('.solve-result');
  const time = await result.innerText();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('OK')).toHaveAttribute('aria-pressed', 'true');
  await button('+2').click();
  await expect(result).toHaveText(`${(Number(time) + 2).toFixed(2)}+`);
  await expect(button('+2')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('OK')).toHaveAttribute('aria-pressed', 'false');
  await button('DNF').click();
  await expect(result).toHaveText(/^DNF/);
  await button('OK').click();
  await expect(result).toHaveText(time);

  await button('Copy').click();
  await expect(button('Copied')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('OLL: Sune (1 wrong turn)');
  expect(copied).toContain('PLL: T');

  await button('Delete').click();
  await button('No').click();
  await expect(heading(page)).toBeVisible();
  await button('Delete').click();
  await button('Yes').click();
  await expect(page.locator('.history-table')).toBeVisible();
  await expect(page.locator('.solve-tr')).toHaveCount(0);

  // Its address is no longer a solve, so Back doesn't return to it, and an old link shows History.
  await page.goto('/?demo#solve-1');
  await expect(page.locator('.history-table')).toBeVisible();
  await expect(page).toHaveURL(/#history$/);
  expect(errors).toEqual([]);
});

test('solves that miss something open, and say why', async ({ page }) => {
  const errors = await openSolve(page);
  await page.getByRole('button', { name: 'Back to history' }).click();
  // The solve just done, as older versions of the app saved it, and one without a cube.
  await page.evaluate(async () => {
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    const file = loaded.find((url) => url.includes('/src/app/timerStore.ts'))!;
    const { useTimer } = await import(/* @vite-ignore */ file);
    const [solve] = useTimer.getState().solves;
    useTimer.setState({
      solves: [
        { ...solve, id: 11, resynced: true },
        { ...solve, id: 12, format: 1, lastLayer: undefined },
        solve,
      ],
    });
  });
  const about = page.locator('.solve-about');
  await page.locator('.solve-tr').nth(0).click();
  await expect(about).toContainText('Resynced: splits may be off');
  await expect(page.locator('.review-main')).toHaveCount(4);

  await page.getByRole('button', { name: 'Back to history' }).click();
  await page.locator('.solve-tr').nth(1).click();
  await expect(heading(page)).toHaveText('Solve #2');
  await row(page, 'PLL').click();
  await expect(step(page).getByRole('heading')).toHaveText('PLL');
  await expect(step(page).locator('.review-line')).toHaveCount(0);

  await page.getByRole('button', { name: 'Back to history' }).click();
  const noCube = { ...makeSolve(0), id: 13 };
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { solves: [noCube] });
  await page.locator('.solve-tr').click();
  await expect(about).toContainText('No cube');
  await expect(page.locator('.review-row')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('History draws more solves as you scroll, and you come back to the same place', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#history');
  await expect(page.locator('.history-table')).toBeVisible();
  // Oldest last, each with its own time; the mean is of all 1,000.
  const solves = Array.from({ length: 1000 }, (_, i) => ({
    ...makeSolve(0, { timeMs: 10_000 + i * 10 }),
    id: 1000 - i,
  }));
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { solves });
  const drawn = page.locator('.solve-tr');
  const table = page.locator('.history-table-scroll');
  const scrollTop = () => table.evaluate((el) => Math.round(el.scrollTop));
  await expect(drawn).toHaveCount(100);
  await expect(page.locator('.mean-row').nth(1).locator('td').first()).toHaveText('14.99');

  await table.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(drawn).toHaveCount(200);
  await table.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(drawn).toHaveCount(300);
  await page.locator('.solve-tr', { hasText: '#790' }).scrollIntoViewIfNeeded();
  const place = await scrollTop();
  expect(place).toBeGreaterThan(1000);

  // Back to history, and Esc, return to it.
  for (const back of ['button', 'Escape']) {
    await page.locator('.solve-tr', { hasText: '#790' }).click();
    await expect(heading(page)).toHaveText('Solve #790');
    if (back === 'button') await page.getByRole('button', { name: 'Back to history' }).click();
    else await page.keyboard.press(back);
    await expect.poll(scrollTop).toBe(place);
    await expect(drawn).toHaveCount(300);
  }

  // From the bar it starts at the top, also from a solve's page.
  await page.locator('.solve-tr', { hasText: '#790' }).click();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(drawn).toHaveCount(100);
  expect(await scrollTop()).toBe(0);

  // A window so tall that 100 rows don't fill it gets more without scrolling.
  await page.setViewportSize({ width: 1240, height: 5000 });
  await expect(drawn).toHaveCount(200);
  expect(errors).toEqual([]);
});

test('detailed mode adds your moves and the turn counts, on every page', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openSolve(page);
  const details = page.getByRole('button', { name: 'Details' });
  const copy = async () => {
    await page.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
    return text;
  };
  const turns = page.locator('.last-solve .stage-turns');
  const moves = page.locator('.history-solves th', { hasText: 'Moves' });
  const help = page.locator('.mean-row .help').first();

  await expect(details).toHaveAttribute('aria-pressed', 'false');
  await row(page, 'F2L').click();
  await expect(step(page).locator('.review-about')).toHaveText(/^\d+\.\d\d$/);
  await expect(step(page).locator('.review-parts tr').first()).toHaveText('Pair 1skip');
  await expect(page.locator('.solve-about')).not.toContainText('Inspection');
  await expect(page.getByText('All turns')).toHaveCount(0);
  const text = await copy();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(moves).toHaveCount(0);
  await expect(help).not.toHaveAttribute('title', /Moves/);
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(page.locator('.stage-row')).toHaveCount(4);
  await expect(turns).toHaveCount(0);

  await page.getByRole('button', { name: 'Review' }).click();
  await details.click();
  await expect(details).toHaveAttribute('aria-pressed', 'true');
  await row(page, 'F2L').click();
  await expect(step(page).locator('.review-about')).toHaveText(/, 3 moves$/);
  await expect(step(page).locator('.review-parts tr').first()).toHaveText('Pair 1skip0 moves');
  await expect(page.locator('.solve-about')).toContainText('Inspection: off');
  await expect(page.getByText('All turns')).toBeVisible();
  expect(await copy()).toBe(text);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(moves).toBeVisible();
  await expect(help).toHaveAttribute('title', /Moves counts only solves with all four splits\./);
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(turns).toHaveText(['1 turn', '3 turns', '8 turns', '14 turns']);

  // The same setting on the settings page.
  await page.getByRole('link', { name: 'Settings' }).click();
  const setting = page.getByRole('group', { name: 'Detailed mode' });
  const off = setting.getByRole('button', { name: 'Off' });
  await expect(off).toHaveAttribute('aria-pressed', 'false');
  await off.click();
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(turns).toHaveCount(0);
  expect(errors).toEqual([]);
});
