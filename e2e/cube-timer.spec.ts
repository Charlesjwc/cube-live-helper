import { expect, test, type Page } from '@playwright/test';
import { SCRAMBLE, SOLUTION, collectErrors, openWithCube, play, startSolve } from './demoCube';
import { expectSolves, rows } from './timerPage';

// Times solves with the simulated cube: live splits, the stop on the solving turn, and the
// space-stop penalty (+2 one turn away, DNF further).

const SOLUTION_TURNS = SOLUTION.split(' ');

async function stopWithSpace(page: Page) {
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
}

test('the cube fills in the splits, stops the timer, and sets the space-stop penalty', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openWithCube(page);

  // A full solve, stopped by the cube.
  await play(page, SCRAMBLE, 20);
  await startSolve(page);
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
  await startSolve(page);
  await play(page, SOLUTION_TURNS.slice(0, -1).join(' '), 50);
  await stopWithSpace(page);
  await expectSolves(page, 2);
  await expect(rows(page).first().locator('.time')).toHaveText(/\+$/);
  await expect(page.locator('.digits')).toHaveText(/\+$/);
  await play(page, SOLUTION_TURNS.at(-1)!, 20);

  // Two turns before solved: DNF.
  await play(page, SCRAMBLE, 20);
  await startSolve(page);
  await play(page, SOLUTION_TURNS.slice(0, -2).join(' '), 50);
  await stopWithSpace(page);
  await expectSolves(page, 3);
  await expect(rows(page).first().locator('.time')).toHaveText(/^DNF/);

  await play(page, SOLUTION_TURNS.slice(-2).join(' '), 20);

  // The solving turn is lost over Bluetooth: the sticker check finds the cube solved and the
  // timer stops at the last turn it saw.
  await play(page, SCRAMBLE, 20);
  await startSolve(page);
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
    await openWithCube(page);
    const connect = page.getByRole('button', { name: 'Connect cube' });

    await play(page, SCRAMBLE, 20);
    await startSolve(page);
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

test('the pairs and OLL steps have splits, also in History', async ({ page }) => {
  const errors = collectErrors(page);
  await openWithCube(page);

  await play(page, SCRAMBLE, 20);
  await startSolve(page);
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

  // In the History page they are in the section that a row opens.
  await page.getByRole('link', { name: 'History' }).click();
  const table = page.locator('.history-table');
  await expect(table.locator('thead > tr:first-child > th')).toHaveText([
    ...['Solve', 'Time', 'Cross', 'F2L', 'OLL', 'PLL', 'Scramble ?', 'Date'],
  ]);
  const lines = table.locator('.details-line');
  await page.getByRole('button', { name: 'Details of solve 1' }).click();
  await expect(lines).toHaveText([
    /^Shortest\d turns?$/,
    ...Array(3).fill(/^Pair \dSkip$/),
    `Pair 4Case 1${partTimes[3]}`,
    'EdgesSkip',
    `CornersSune${partTimes[5]}`,
    'CaseT',
  ]);
  // One solve, so its mean is its own time. Skips are left out.
  await page.getByRole('button', { name: 'Details of mean of all' }).click();
  await expect(lines).toHaveText([
    ...[1, 2, 3].map((n) => `Pair ${n}—`),
    `Pair 4${partTimes[3]}`,
    'Edges—',
    `Corners${partTimes[5]}`,
  ]);

  expect(errors).toEqual([]);
});

test('a PLL that only needs a U turn is a skip, and is left out of the means', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const errors = collectErrors(page);
  await openWithCube(page);
  // The yellow side, which is your U.
  await play(page, 'D', 20);
  await startSolve(page);
  await play(page, "D'", 20);
  await expectSolves(page, 1);
  const pll = page.locator('.last-solve .stage-bar-box').last();
  await expect(pll.locator('.stage-row-time')).toHaveText('skip');
  const turns = pll.locator('.stage-turns');
  await expect(turns).toHaveText(/^U' \d+\.\d\d$/);
  const time = (await turns.innerText()).split(' ')[1];
  // On one line, like the other stages.
  const heights = await page
    .locator('.last-solve .stage-bar-box')
    .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(new Set(heights).size).toBe(1);

  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.locator('.solve-tr .stage-cell').last()).toHaveText('skip');
  await expect(page.locator('.mean-row .stage-cell').last()).toHaveText('—');
  const block = page.locator('.details-block').last();
  await page.getByRole('button', { name: 'Details of solve 1' }).click();
  await expect(block.locator('p')).toHaveText(['PLL1 turn', 'CaseSkip', `ThenU'${time}`]);
  await page.getByRole('button', { name: 'Details of mean of all' }).click();
  await expect(block.locator('p')).toHaveText(['PLL—', 'Skips left out1']);

  await page.locator('.solve-tr').click();
  const row = page.locator('.review-row').last();
  await expect(row).toHaveText('PLLskip');
  await row.click();
  await expect(page.locator('.review-verdict')).toHaveText(`Skipped, then U', ${time}`);
  expect(errors).toEqual([]);
});
