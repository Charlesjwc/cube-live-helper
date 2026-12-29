import { expect, test, type Page } from '@playwright/test';
import { expectSolves, waitForScramble } from './timerPage';

// The Settings page, and the debug page opened from it.

const row = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const pick = (page: Page, setting: string, value: string) =>
  row(page, setting).getByRole('button', { name: value, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

test('the settings change the timer page and survive a reload', async ({ page }) => {
  await page.goto('/?demo');
  await link(page, 'Settings').click();
  await expect(pick(page, 'Inspection', 'Off')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Inspection', 'On').click();
  await pick(page, 'Help during a solve', 'Off').click();
  await pick(page, 'Colors', 'Light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await link(page, 'Timer').click();
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspection on' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Helper off' })).toBeVisible();

  await link(page, 'Settings').click();
  await page.reload();
  await expect(pick(page, 'Inspection', 'On')).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(page, 'Help during a solve', 'Off')).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(page, 'Colors', 'Light')).toHaveAttribute('aria-pressed', 'true');
});

test('exported solves can be imported again', async ({ page }) => {
  await page.goto('/');
  for (let i = 0; i < 2; i++) {
    await waitForScramble(page);
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    await page.keyboard.press('Space');
    await expectSolves(page, i + 1);
  }
  await link(page, 'History').click();
  const solves = page.locator('.solve-tr');
  await expect(solves).toHaveCount(2);
  const before = await solves.allInnerTexts();

  await link(page, 'Settings').click();
  const download = page.waitForEvent('download');
  await pick(page, 'Saved solves', 'Export').click();
  const file = await (await download).path();

  await link(page, 'History').click();
  await solves.first().click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(solves).toHaveCount(1);

  await link(page, 'Settings').click();
  const message = row(page, 'Saved solves').locator('> p');
  /** Press Import and pick a file. */
  const importPicked = async (picked: string) => {
    const chooser = page.waitForEvent('filechooser');
    await pick(page, 'Saved solves', 'Import').click();
    await (await chooser).setFiles(picked);
  };
  await importPicked(file);
  await expect(message).toHaveText('Added 1 solve. 1 was already here.');
  await importPicked(file);
  await expect(message).toHaveText('Nothing to add: all 2 solves are already here.');
  await importPicked('README.md');
  await expect(message).toHaveText("Couldn't import: this isn't a file exported by this app.");
  await expect(message).toHaveClass('error-line');

  // The next export clears the message.
  await pick(page, 'Saved solves', 'Export').click();
  await expect(message).toHaveCount(0);
  await link(page, 'History').click();
  await expect(solves).toHaveCount(2);
  expect(await solves.allInnerTexts()).toEqual(before);
});

test('"Set to solved" needs a cube, and the debug page opens and goes back', async ({ page }) => {
  await page.goto('/?demo#settings');
  await page.evaluate(() => window.demoCube!.pause());
  await expect(pick(page, 'My cube is solved', 'Set to solved')).toBeDisabled();
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await page.evaluate(() => window.demoCube!.play('R U'));
  await pick(page, 'My cube is solved', 'Set to solved').click();

  await pick(page, 'Debug page', 'Open').click();
  await expect(page.locator('.cube-status')).toContainText('Solved');
  await expect(link(page, 'Settings')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Back to settings' }).click();
  await expect(page.locator('.settings')).toBeVisible();
});
