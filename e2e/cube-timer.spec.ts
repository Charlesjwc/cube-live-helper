import { expect, test, type Page } from '@playwright/test';
import { SOLVED, applyAlg } from '../src/core/cube';
import { bestCross, crossText } from '../src/core/cross';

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

const rows = (page: Page) => page.locator('.solve-list > li');

test('the cube fills in the splits, stops the timer, and sets the space-stop penalty', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  // A full solve, stopped by the cube.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION, 150);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('.hint')).toBeVisible();

  const splitRows = page.locator('.timer-main .splits tbody tr:not(.sub-split)');
  const totals: number[] = [];
  const moves: number[] = [];
  for (let i = 0; i < 4; i++) {
    const cells = splitRows.nth(i).locator('td');
    totals.push(Number(await cells.nth(2).innerText()));
    moves.push(Number(await cells.nth(3).innerText()));
  }
  expect(moves).toEqual([1, 3, 7, 14]);
  for (let i = 1; i < 4; i++) expect(totals[i]).toBeGreaterThan(totals[i - 1]);
  const total = Number(await rows(page).first().locator('.time').innerText());
  expect(total).toBe(totals[3]);

  // Stopped with space one turn before solved: +2.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -1).join(' '), 50);
  await stopWithSpace(page);
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first().locator('.time')).toHaveText(/\+$/);
  await expect(page.locator('.digits')).toHaveText(/\+$/);
  await play(page, SOLUTION_TURNS.at(-1)!, 20);

  // Two turns before solved: DNF.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -2).join(' '), 50);
  await stopWithSpace(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first().locator('.time')).toHaveText(/^DNF/);

  await play(page, SOLUTION_TURNS.slice(-2).join(' '), 20);

  // The solving turn is lost over Bluetooth: the sticker check finds the cube solved and the
  // timer stops at the last turn it saw.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION_TURNS.slice(0, -1).join(' '), 50);
  await page.evaluate(() => window.demoCube!.skipNextTurn());
  await play(page, SOLUTION_TURNS.at(-1)!, 20);
  await expect(rows(page)).toHaveCount(4, { timeout: 10_000 });
  await expect(rows(page).first().locator('.time')).toHaveText(/^\d+\.\d\d$/);
  await rows(page).first().locator('.solve-row').click();
  await expect(page.locator('.solve-details')).toContainText('Resynced: splits may be off');
  // PLL ends at the final time with 0 moves.
  const pll = page.locator('.solve-details .splits tbody tr:not(.sub-split)').nth(3).locator('td');
  await expect(pll.nth(2)).toHaveText(await rows(page).first().locator('.time').innerText());
  await expect(pll.nth(3)).toHaveText('0');

  // A resynced solve has dashes for every pair and OLL step.
  const resyncedParts = page.locator('.solve-details .splits .sub-split td:not(:first-child)');
  await expect(resyncedParts).toHaveText(Array(18).fill('—'));

  expect(errors).toEqual([]);
});

for (const kind of ['by hand', 'by itself']) {
  test(`reconnecting ${kind} onto a solved cube keeps the timer running`, async ({ page }) => {
    await page.goto('/?demo');
    await page.evaluate(() => window.demoCube!.pause());
    const connect = page.getByRole('button', { name: 'Connect', exact: true });
    await connect.click();
    await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
    await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

    await play(page, SCRAMBLE, 20);
    await startTimer(page);
    await play(page, SOLUTION_TURNS.slice(0, 4).join(' '), 50);
    if (kind === 'by hand') {
      await page.getByRole('button', { name: 'Disconnect' }).click();
      await expect(connect).toBeVisible();
    } else {
      await page.evaluate(() => window.demoCube!.sleep(2));
      await expect(page.locator('.connection')).toContainText('Reconnecting');
    }
    // The rest of the solve, while the page can't see it.
    await play(page, SOLUTION_TURNS.slice(4).join(' '), 20);
    if (kind === 'by hand') await connect.click();
    await expect(page.locator('.dot-connected')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.helper')).toContainText('Solved');
    await page.waitForTimeout(1000);
    await expect(rows(page)).toHaveCount(0);

    await stopWithSpace(page);
    await expect(rows(page)).toHaveCount(1);
    const time = await rows(page).first().locator('.time').innerText();
    expect(time).toMatch(/^\d+\.\d\d$/); // no penalty
    expect(Number(time)).toBeGreaterThan(1.5); // the 4 turns it saw took about 0.2 s
    await rows(page).first().locator('.solve-row').click();
    await expect(page.locator('.solve-details')).toContainText('Resynced: splits may be off');
  });
}

test('the pairs and OLL steps have splits, and columns when ticked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  const parts = page.locator('.timer-main .splits .sub-split');
  // Live: after the cross three pairs are home, and the fourth is not in yet.
  await play(page, SOLUTION_TURNS[0], 50);
  await expect(parts.locator('td:nth-child(2)')).toHaveText([
    'skip',
    'skip',
    'skip',
    '—',
    '—',
    '—',
  ]);
  await play(page, SOLUTION_TURNS.slice(1).join(' '), 50);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('.timer-main .splits tbody td:first-child')).toHaveText([
    'Cross (white)',
    'F2L',
    'Pair 1',
    'Pair 2',
    'Pair 3',
    'Pair 4',
    'OLL',
    'Edges',
    'Corners',
    'PLL',
  ]);
  await expect(parts.locator('td:nth-child(4)')).toHaveText(['0', '0', '0', '3', '0', '7']);
  const partTimes = await parts.locator('td:nth-child(2)').allInnerTexts();
  expect(partTimes.map((t) => t === 'skip')).toEqual([true, true, true, false, true, false]);

  // The expanded table: the columns are there only when ticked, and the tick is remembered.
  const table = page.locator('.history-table');
  const headers = table.locator('.wide > thead > tr:first-child > th');
  const tick = table.getByRole('checkbox', { name: 'Show pairs and OLL steps' });
  const plain = ['#', 'Time', 'Cross', 'F2L', 'OLL', 'PLL', 'Moves', 'Date'];
  const full = [
    ...plain.slice(0, 4),
    ...['P1', 'P2', 'P3', 'P4', 'OLL', 'Edges', 'Corners'],
    ...plain.slice(5),
  ];
  const help = table.locator('.mean-row .help').first();
  await page.getByRole('button', { name: 'Expand' }).click();
  await expect(headers).toHaveText(plain);
  await expect(tick).not.toBeChecked();
  await tick.check();
  await expect(headers).toHaveText(full);
  await expect(help).toHaveAttribute('title', /Pairs and OLL steps leave out resynced solves\.$/);
  const cells = table.locator('.solve-tr').first().locator('td');
  await expect(cells).toHaveCount(14);
  const cellTexts = await cells.allInnerTexts();
  expect([...cellTexts.slice(4, 8), ...cellTexts.slice(9, 11)]).toEqual(partTimes);
  // One solve, so its mean is its own time (a skip is 0).
  await expect(table.locator('.mean-row').first().locator('td').nth(6)).toHaveText(partTimes[3]);
  await expect(table.locator('.mean-row').first().locator('td').nth(3)).toHaveText('0.00');

  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Expand' }).click();
  await expect(headers).toHaveText(full);
  await tick.uncheck();
  await expect(headers).toHaveText(plain);
  await expect(help).toHaveAttribute('title', /all four splits\.$/);

  expect(errors).toEqual([]);
});

test("the solve details list the F2L pairs with their cases and the case's picture", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  // The known solve puts in one pair (green-orange, case 1) with its shown algorithm.
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION, 50);
  await expect(rows(page)).toHaveCount(1);
  await rows(page).first().locator('.solve-row').click();

  const review = page.locator('.solve-details .f2l-review');
  await expect(review.locator('h4')).toHaveText('F2L');
  // The other three pairs were home with the cross, so this is the table's Pair 4.
  const line = review.getByRole('button', {
    name: 'Pair 4: green-orange, case 1 · standard algorithm',
  });
  await expect(line).toBeVisible();
  await expect(review.locator('.f2l-review-pair p')).toHaveText([
    ...[1, 2, 3].map((n) => new RegExp(`^Pair ${n}: .*, already in when the cross was done$`)),
    'Hold green in front',
    "Standard (3): R U R'",
    "Yours (3): R U R' · as short as the standard",
  ]);

  const picture = review.getByRole('img', { name: 'F2L case, as you hold the cube' });
  await expect(picture).toHaveCount(0);
  await line.click();
  await expect(picture).toBeVisible();
  await line.click();
  await expect(picture).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('the solve details compare your cross with the shortest one', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);

  // The known solve starts with the shown cross (one turn).
  const shortest = bestCross(applyAlg(SOLVED, SCRAMBLE));
  expect(shortest.map((t) => t.face + ['', '', '2', "'"][t.amount])).toEqual(
    SOLUTION_TURNS.slice(0, shortest.length),
  );
  await play(page, SCRAMBLE, 20);
  await startTimer(page);
  await play(page, SOLUTION, 50);
  await expect(rows(page)).toHaveCount(1);
  await rows(page).first().locator('.solve-row').click();

  const review = page.locator('.solve-details .cross-review');
  await expect(review.locator('h4')).toHaveText('Cross (white down, green front)');
  const text = crossText(shortest);
  await expect(review.locator('.cross-review-turns').nth(0)).toHaveText(
    `Shortest (${shortest.length}): ${text}`,
  );
  await expect(review.locator('.cross-review-turns').nth(1)).toHaveText(
    `Yours (${shortest.length}): ${text} · as short as possible`,
  );
  expect(errors).toEqual([]);
});
