import { expect, test, type Page } from '@playwright/test';
import { expectSolves, rows } from './timerPage';

// Times solves with the simulated cube: live splits, the stop on the solving turn, and the
// space-stop penalty (+2 one turn away, DNF further).

// The known solve of knownSolve.fixture.ts, in our model's letters.
const SCRAMBLE = "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2";
const SOLUTION = "F2 L D L' L D L' D L D2 L' L D L' D' L' F L2 D' L' D' L D L' F'";
const SOLUTION_TURNS = SOLUTION.split(' ');

const play = (page: Page, alg: string, everyMs: number) =>
  page.evaluate(([a, ms]) => window.demoCube!.play(a, ms), [alg, everyMs] as const);

async function startTimer(page: Page) {
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.hint')).toHaveCount(0);
}

async function stopWithSpace(page: Page) {
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
}

test('the cube fills in the splits, stops the timer, and sets the space-stop penalty', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  // A full solve, stopped by the cube.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION, 150);
  await expectSolves(page, 1);
  await expect(page.locator('.hint')).toBeVisible();

  const last = page.locator('.last-solve');
  await expect(last.locator('.stage-turns')).toHaveText([
    '1 turn',
    '3 turns',
    '7 turns',
    '14 turns',
  ]);
  const times = await last.locator('.stage-row-time').allInnerTexts();
  const total = Number(await rows(page).first().locator('.time').innerText());
  // Each time is rounded down to hundredths, so the sum can be a little less.
  const sum = times.reduce((ms, time) => ms + Number(time), 0);
  expect(sum).toBeGreaterThan(total - 0.05);
  expect(sum).toBeLessThan(total + 0.01);
  // The slowest stage has the longest bar.
  const bars = await last
    .locator('.stage-bar')
    .evaluateAll((all) => all.map((bar) => bar.getBoundingClientRect().width));
  expect(bars.indexOf(Math.max(...bars))).toBe(3);

  // Stopped with space one turn before solved: +2.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -1).join(' '), 50);
  await stopWithSpace(page);
  await expectSolves(page, 2);
  await expect(rows(page).first().locator('.time')).toHaveText(/\+$/);
  await expect(page.locator('.digits')).toHaveText(/\+$/);
  await play(page, SOLUTION_TURNS.at(-1)!, 20);

  // Two turns before solved: DNF.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -2).join(' '), 50);
  await stopWithSpace(page);
  await expectSolves(page, 3);
  await expect(rows(page).first().locator('.time')).toHaveText(/^DNF/);

  await play(page, SOLUTION_TURNS.slice(-2).join(' '), 20);

  // The solving turn is lost over Bluetooth: the sticker check finds the cube solved and the
  // timer stops at the last turn it saw.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -1).join(' '), 50);
  await page.evaluate(() => window.demoCube!.skipNextTurn());
  await play(page, SOLUTION_TURNS.at(-1)!, 20);
  await expectSolves(page, 4);
  await expect(rows(page).first().locator('.time')).toHaveText(/^\d+\.\d\d$/);
  const resyncedTime = await rows(page).first().locator('.time').innerText();
  await rows(page).first().locator('.solve-row').click();
  await expect(page.locator('.solve-about')).toContainText('Resynced: splits may be off');
  // The splits it has are listed, without the pairs. The PLL is not called unfinished.
  await expect(page.locator('.review-main')).toHaveCount(4);
  await expect(page.locator('.review-row', { hasText: /^Pair/ })).toHaveCount(0);
  await expect(page.locator('.review-wrong')).toHaveCount(0);
  await expect(page.locator('.review-main .review-time').last()).toHaveText(/^\d+\.\d\d$/);
  await expect(page.locator('.solve-result')).toHaveText(resyncedTime);

  expect(errors).toEqual([]);
});

for (const kind of ['by hand', 'by itself']) {
  test(`reconnecting ${kind} onto a solved cube keeps the timer running`, async ({ page }) => {
    await page.goto('/?demo');
    await page.evaluate(() => window.demoCube!.pause());
    const connect = page.getByRole('button', { name: 'Connect cube' });
    await connect.click();
    await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
    await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

    await play(page, SCRAMBLE, 20);
    await startTimer(page);
    await play(page, SOLUTION_TURNS.slice(0, 4).join(' '), 50);
    if (kind === 'by hand') {
      await page.getByRole('button', { name: 'Cube connected' }).click();
      await page.getByRole('button', { name: 'Disconnect' }).click();
      await expect(connect).toBeVisible();
    } else {
      await page.evaluate(() => window.demoCube!.sleep(2));
      await expect(page.getByRole('button', { name: 'Reconnecting…' })).toBeVisible();
    }
    // The rest of the solve, while the page can't see it.
    await play(page, SOLUTION_TURNS.slice(4).join(' '), 20);
    if (kind === 'by hand') await connect.click();
    await expect(page.locator('.dot-connected')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.step-title')).toHaveText('Solved');
    await page.waitForTimeout(1000);
    await expect(rows(page)).toHaveCount(0);

    await stopWithSpace(page);
    await expectSolves(page, 1);
    const time = await rows(page).first().locator('.time').innerText();
    expect(time).toMatch(/^\d+\.\d\d$/); // no penalty
    expect(Number(time)).toBeGreaterThan(1.5); // the 4 turns it saw took about 0.2 s
    await rows(page).first().locator('.solve-row').click();
    await expect(page.locator('.solve-about')).toContainText('Resynced: splits may be off');
  });
}

test('the pairs and OLL steps have splits, and columns when turned on', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION, 50);
  await expectSolves(page, 1);
  const last = page.locator('.last-solve');
  await expect(last.locator('.stage-bar-box > strong:first-child')).toHaveText([
    'Cross',
    'F2L',
    'OLL',
    'PLL',
  ]);
  const parts = last.locator('.split-part');
  await expect(parts).toHaveText([
    '1 skip',
    '2 skip',
    '3 skip',
    /^4 \d+\.\d\d$/,
    'Edges skip',
    /^Corners \d+\.\d\d$/,
  ]);
  const partTimes = (await parts.allInnerTexts()).map((part) => part.split(/\s+/)[1]);

  // The History page: the columns are there only when the button is on, and it is remembered.
  const table = page.locator('.history-table');
  const headers = table.locator('thead > tr:first-child > th');
  const button = page.getByRole('button', { name: 'Pairs and OLL steps' });
  const plain = ['#', 'Time', 'Cross', 'F2L', 'OLL', 'PLL', 'Moves', 'Date'];
  const full = [
    ...plain.slice(0, 4),
    ...['P1', 'P2', 'P3', 'P4', 'OLL', 'Edges', 'Corners'],
    ...plain.slice(5),
  ];
  const help = table.locator('.mean-row .help').first();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(headers).toHaveText(plain);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(headers).toHaveText(full);
  await expect(help).toHaveAttribute('title', /Pairs and OLL steps leave out resynced solves\.$/);
  const cells = table.locator('.solve-tr').first().locator('td');
  await expect(cells).toHaveCount(14);
  const cellTexts = await cells.allInnerTexts();
  expect([...cellTexts.slice(4, 8), ...cellTexts.slice(9, 11)]).toEqual(partTimes);
  // One solve, so its mean is its own time (a skip is 0).
  await expect(table.locator('.mean-row').first().locator('td').nth(6)).toHaveText(partTimes[3]);
  await expect(table.locator('.mean-row').first().locator('td').nth(3)).toHaveText('0.00');

  // Reloading stays on the History page.
  await page.reload();
  await expect(headers).toHaveText(full);
  await button.click();
  await expect(headers).toHaveText(plain);
  await expect(help).toHaveAttribute('title', /all four splits\.$/);

  expect(errors).toEqual([]);
});
