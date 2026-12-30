import { expect, test, type Page } from '@playwright/test';
import { makeSolve } from '../src/data/testSolve.fixture';
import { setStore } from './setStore';
import { expectSolves, waitForScramble } from './timerPage';

// The page of one solve: its steps, extra info, the penalty, copying and deleting, and solves that
// miss something. And how you get there: the rows of the History page and what they open.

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

  // Extra info: the numbers and every move, closed again after a reload.
  await page.setViewportSize({ width: 1240, height: 755 });
  const button = page.getByRole('button', { name: 'Extra info' });
  const extra = page.locator('.extra-info');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(extra.locator('.extra-facts')).toHaveText(
    /^Inspection off\s*Moves 26\s*Moves per second \d+\.\d$/,
  );
  await expect(extra.locator('.extra-line > :first-child')).toHaveText([
    'Cross',
    'Pair 4, green-orange',
    'OLL corners',
    'PLL',
  ]);
  await expect(extra.locator('.extra-line').nth(1)).toContainText(
    /3 moves, green in front\s*R U R'/,
  );
  for (const width of [1440, 1024, 760]) {
    await page.setViewportSize({ width, height: 755 });
    await expect.poll(async () => (await overflow()).width).toBe(0);
  }
  await button.click();
  await expect(extra).toHaveCount(0);
  await button.click();
  await expect(extra).toBeVisible();

  // A reload stays on this solve, and Esc goes to the history.
  await page.reload();
  await expect(heading(page)).toBeVisible();
  await expect(extra).toHaveCount(0);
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

test('a History row opens its details, one at a time', async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 755 });
  const errors = await openSolve(page);
  await page.evaluate(async () => {
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    const file = loaded.find((url) => url.includes('/src/app/timerStore.ts'))!;
    const { useTimer } = await import(/* @vite-ignore */ file);
    const [solve] = useTimer.getState().solves;
    const solves = Array.from({ length: 5000 }, (_, i) => ({ ...solve, id: 5000 - i }));
    solves[2] = { ...solves[2], resynced: true };
    useTimer.setState({ solves });
  });
  await page.getByRole('link', { name: 'History' }).click();
  const arrow = (name: string) => page.getByRole('button', { name: `Details of ${name}` });
  const details = page.locator('.details');
  const table = page.locator('.history-table-scroll');
  const isOpen = (name: string, open: boolean) =>
    expect(arrow(name)).toHaveAttribute('aria-expanded', String(open));

  await arrow('solve 5000').click();
  await isOpen('solve 5000', true);
  await expect(details.locator('.details-line').last()).toHaveText('CaseT');
  await expect(details.locator('.review-wrong')).toHaveText(['Sune', ', 1 wrong turn']);
  await expect(details).toContainText('Scramble');
  // A click inside does nothing.
  await details.locator('.details-head').first().click();
  await expect(details).toHaveCount(1);

  // Another arrow moves it, and stays under the mouse; the same one closes it.
  const top = async () => (await arrow('solve 4993').boundingBox())!.y;
  await table.evaluate((el) => el.scrollTo(0, 400));
  const before = await top();
  await arrow('solve 4993').click();
  await isOpen('solve 5000', false);
  await isOpen('solve 4993', true);
  await expect(details).toHaveCount(1);
  expect(Math.abs((await top()) - before)).toBeLessThan(2);
  await arrow('solve 4993').click();
  await expect(details).toHaveCount(0);

  await arrow('solve 4998').click();
  await expect(details).toContainText('Resynced: splits may be off');

  // The last row in view: what it opens is scrolled into view.
  await table.evaluate((el) => el.scrollTo(0, 0));
  await page.locator('.solve-tr').nth(11).scrollIntoViewIfNeeded();
  await arrow('solve 4989').click();
  const inView = async () => {
    const box = (await table.boundingBox())!;
    const section = (await details.boundingBox())!;
    return section.y + section.height <= box.y + box.height + 1;
  };
  await expect.poll(inView).toBe(true);

  // The rows of means.
  await arrow('mean of last 12').click();
  await isOpen('solve 4989', false);
  await expect(details.locator('.details-line')).toHaveCount(6);
  await expect(details.getByRole('button')).toHaveCount(0);

  // Esc closes what is open first, and then goes to the timer.
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(table).toBeVisible();
  await arrow('solve 5000').click();

  // The row still opens the solve, and so does Review; back finds the section open.
  await page.locator('.solve-tr').nth(1).click();
  await expect(heading(page)).toHaveText('Solve #4999');
  await page.keyboard.press('Escape');
  await isOpen('solve 5000', true);
  await details.getByRole('button', { name: 'Review' }).click();
  await expect(heading(page)).toHaveText('Solve #5000');
  await page.getByRole('button', { name: 'Back to history' }).click();
  await isOpen('solve 5000', true);

  // Nothing sticks out, also with the means open in a low window.
  for (const row of ['solve 5000', 'mean of all']) {
    if (row === 'mean of all') await arrow(row).click();
    for (const width of [1440, 1024, 760]) {
      await page.setViewportSize({ width, height: 640 });
      const wide = () =>
        page.evaluate(() => {
          const box = document.querySelector('.history-table-scroll')!;
          const root = document.documentElement;
          return [box.scrollWidth - box.clientWidth, root.scrollWidth - innerWidth];
        });
      await expect.poll(wide).toEqual([0, 0]);
    }
  }

  // From the bar everything is closed, and Esc goes to the timer.
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(details).toHaveCount(0);

  // Quick, also with 5,000 solves: the time until the section is drawn.
  const timeToOpen = (name: string) =>
    arrow(name).evaluate(async (button: HTMLElement) => {
      const start = performance.now();
      button.click();
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      return performance.now() - start;
    });
  expect(await timeToOpen('solve 4999')).toBeLessThan(200);
  expect(await timeToOpen('mean of all')).toBeLessThan(1000);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.digits')).toBeVisible();
  expect(errors).toEqual([]);
});
