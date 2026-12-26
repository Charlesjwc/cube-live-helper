import { expect, test, type Page } from '@playwright/test';

// Drives the timer page with the keyboard alone: hold-space timing, a too-short hold,
// inspection with a +2, Escape, deleting a solve, and switching to the debug page and back.

const rows = (page: Page) => page.locator('.solve-list > li');

async function waitForScramble(page: Page) {
  await expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', {
    timeout: 30_000,
  });
}

/** Hold space for `ms` and let go. */
async function holdSpace(page: Page, ms: number) {
  await page.keyboard.down('Space');
  await page.waitForTimeout(ms);
  await page.keyboard.up('Space');
}

test('times a solve with space, keeps it after a reload, and ignores a short hold', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await waitForScramble(page);

  // A 100 ms hold starts nothing.
  await holdSpace(page, 100);
  await page.waitForTimeout(300);
  await expect(page.locator('.digits')).toHaveText('0.00');

  // Hold 400 ms, release, wait about 1 s, stop.
  const scramble = await page.locator('.scramble').innerText();
  await holdSpace(page, 400);
  await page.waitForTimeout(1000);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');

  await expect(rows(page)).toHaveCount(1);
  const time = Number(await rows(page).first().locator('.time').innerText());
  expect(time).toBeGreaterThanOrEqual(0.9);
  expect(time).toBeLessThanOrEqual(2);
  await expect(page.locator('.summary')).toContainText('Solves: 1');
  // A new scramble comes after the solve.
  await waitForScramble(page);
  await expect(page.locator('.scramble')).not.toHaveText(scramble);

  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await rows(page).first().locator('.solve-row').click();
  await expect(page.locator('.solve-details')).toContainText(scramble);
  await expect(page.locator('.solve-details')).toContainText('No cube: total time only');
  expect(errors).toEqual([]);
});

test('inspection over 15 s gives +2', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await waitForScramble(page);
  await page.getByLabel('Inspection (15 s)').check();
  // Take focus off the checkbox, as a person would.
  await page.locator('.digits').click();

  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(page.locator('.digits')).toHaveText('15');
  await page.clock.fastForward(16_000);
  await expect(page.locator('.digits')).toHaveText('+2');

  await page.keyboard.down('Space');
  await page.clock.fastForward(400);
  await page.keyboard.up('Space');
  await page.clock.fastForward(1000);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');

  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().locator('.time')).toHaveText(/\+$/);
});

test('Escape cancels a solve, and Delete removes one', async ({ page }) => {
  await page.goto('/');
  await waitForScramble(page);

  await holdSpace(page, 400);
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(rows(page)).toHaveCount(0);

  await holdSpace(page, 400);
  await page.waitForTimeout(300);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(rows(page)).toHaveCount(1);

  await rows(page).first().locator('.solve-row').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.confirm')).toContainText('Delete this solve?');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(rows(page)).toHaveCount(0);
});

test('exported solves can be imported again', async ({ page }) => {
  await page.goto('/');
  const importButton = page.getByRole('button', { name: 'Import solves' });
  const message = page.locator('.history .buttons + p');
  /** Press Import solves and pick a file. */
  const importPicked = async (file: string) => {
    const chooser = page.waitForEvent('filechooser');
    await importButton.click();
    await (await chooser).setFiles(file);
  };
  await waitForScramble(page);
  for (let i = 0; i < 2; i++) {
    await holdSpace(page, 400);
    // No import while the timer runs.
    await expect(importButton).toBeDisabled();
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await expect(rows(page)).toHaveCount(i + 1);
    await waitForScramble(page);
  }
  const before = await rows(page).allInnerTexts();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export solves' }).click();
  const file = await (await download).path();

  await rows(page).first().locator('.solve-row').click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(rows(page)).toHaveCount(1);

  await importPicked(file);
  await expect(message).toHaveText('Added 1 solve. 1 was already here.');
  expect(await rows(page).allInnerTexts()).toEqual(before);
  await importPicked(file);
  await expect(message).toHaveText('Nothing to add: all 2 solves are already here.');

  await importPicked('README.md');
  await expect(message).toHaveText("Couldn't import: this isn't a file exported by this app.");
  await expect(message).toHaveClass('error-line');
  expect(await rows(page).allInnerTexts()).toEqual(before);

  // The next export clears the message.
  await page.getByRole('button', { name: 'Export solves' }).click();
  await expect(message).toHaveCount(0);
});

test('the Debug page link shows the connection page and Timer comes back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Debug page' }).click();
  await expect(page.locator('.subtitle')).toHaveText('Debug: connection test');
  await page.getByRole('link', { name: 'Timer' }).click();
  await expect(page.locator('.digits')).toBeVisible();
});

test('a failed save shows a red line under the timer', async ({ page }) => {
  // Make the browser's database refuse to open, as some private windows do.
  await page.addInitScript(() => {
    indexedDB.open = () => {
      throw new Error('The database is blocked');
    };
  });
  await page.goto('/');
  await waitForScramble(page);
  await holdSpace(page, 400);
  await page.waitForTimeout(300);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(page.locator('.timer-box .error-line')).toContainText("Couldn't save this solve:");
});

test('History shows every solve with the average rows; space starts nothing; Esc goes back', async ({
  page,
}) => {
  await page.goto('/');
  for (let i = 0; i < 2; i++) {
    await waitForScramble(page);
    await holdSpace(page, 400);
    await page.waitForTimeout(300);
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await expect(rows(page)).toHaveCount(i + 1);
  }
  await waitForScramble(page);
  await page.getByRole('link', { name: 'History' }).click();
  const table = page.locator('.history-table');
  await expect(table.locator('tbody .solve-tr')).toHaveCount(2);
  await expect(table.locator('.mean-row')).toHaveText([/Mean of last 12/, /Mean of all/]);
  const rest =
    'Times include +2s. Each split column counts only the solves that reached that stage, and ' +
    'a skip counts as 0. Moves counts only solves with all four splits.';
  await expect(table.locator('.mean-row .help').nth(0)).toHaveAttribute(
    'title',
    'Your newest 12 solves, minus any DNFs, averaged. It can use fewer than 12. ' + rest,
  );
  await expect(table.locator('.mean-row .help').nth(1)).toHaveAttribute(
    'title',
    'All your solves, minus any DNFs, averaged. ' + rest,
  );
  await expect(page.locator('.digits')).toHaveCount(0);

  // Space starts nothing on this page.
  await holdSpace(page, 400);
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(table).toHaveCount(0);
  await expect(page.locator('.digits')).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator('.hint')).toBeVisible();

  // The timer page's own way there, and the button back.
  await page.getByRole('button', { name: 'Expand' }).click();
  await expect(table).toBeVisible();
  await page.getByRole('button', { name: 'Back to timer' }).click();
  await expect(page.locator('.digits')).toBeVisible();
});
