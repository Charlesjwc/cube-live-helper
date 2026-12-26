import { expect, test, type Page } from '@playwright/test';

// The Settings page, and the debug page opened from it.

const row = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const pick = (page: Page, setting: string, value: string) =>
  row(page, setting).getByRole('button', { name: value, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

test('the settings change the timer page and survive a reload', async ({ page }) => {
  await page.goto('/');
  await link(page, 'Settings').click();
  await expect(pick(page, 'Inspection', 'Off')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Inspection', 'On').click();
  await pick(page, 'Help during a solve', 'Off').click();
  await pick(page, 'Colors', 'Light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await link(page, 'Timer').click();
  await expect(page.getByLabel('Inspection (15 s)')).toBeChecked();
  await expect(page.getByLabel('Helper')).not.toBeChecked();
  await expect(page.locator('.helper')).toHaveCount(0);

  await link(page, 'Settings').click();
  await page.reload();
  await expect(pick(page, 'Inspection', 'On')).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(page, 'Help during a solve', 'Off')).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(page, 'Colors', 'Light')).toHaveAttribute('aria-pressed', 'true');
});

test('solves are exported and imported from the settings', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', {
    timeout: 30_000,
  });
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await page.keyboard.press('Space');
  await expect(page.locator('.solve-list > li')).toHaveCount(1);

  await link(page, 'Settings').click();
  const download = page.waitForEvent('download');
  await pick(page, 'Saved solves', 'Export').click();
  const file = await (await download).path();
  const chooser = page.waitForEvent('filechooser');
  await pick(page, 'Saved solves', 'Import').click();
  await (await chooser).setFiles(file);
  await expect(row(page, 'Saved solves')).toContainText('Nothing to add');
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
