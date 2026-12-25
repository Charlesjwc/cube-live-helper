import { expect, test, type Page } from '@playwright/test';

// The bar on every page: the theme, the links and the cube menu.

const cubeButton = (page: Page) => page.locator('.cube-button');
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

async function connectCube(page: Page) {
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.pause());
  await expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', {
    timeout: 30_000,
  });
  await expect(cubeButton(page)).toHaveText('Connect cube');
  await cubeButton(page).click();
  await expect(cubeButton(page)).toHaveText('Cube connected');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
}

async function startSolve(page: Page) {
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
}

test('the theme is dark, switches, and is remembered', async ({ page }) => {
  await page.goto('/');
  expect(await theme(page)).toBe('dark');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(17, 22, 27)');
  // The theme button sits right next to the cube button.
  const themeBox = (await page.getByRole('button', { name: 'Light' }).boundingBox())!;
  const cubeBox = (await cubeButton(page).boundingBox())!;
  expect(cubeBox.x - (themeBox.x + themeBox.width)).toBeCloseTo(12, 0);
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(233, 237, 239)');
  await page.reload();
  expect(await theme(page)).toBe('light');
  await page.getByRole('button', { name: 'Dark' }).click();
  expect(await theme(page)).toBe('dark');
});

test('the links and the theme button are off during a solve', async ({ page }) => {
  await connectCube(page);
  await page.evaluate(() => window.demoCube!.play('R U'));
  await startSolve(page);
  const history = page.getByRole('link', { name: 'History' });
  await expect(history).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Light' })).toBeDisabled();
  await history.click({ force: true });
  await expect(page.locator('.digits')).toBeVisible();
  await expect(cubeButton(page)).toBeEnabled();

  await page.keyboard.press('Escape');
  await expect(history).toBeEnabled();
  await history.click();
  await expect(page.locator('.history-table')).toBeVisible();
  await expect(history).toHaveAttribute('aria-current', 'page');
});

test('the cube menu shows the cube, closes, and disconnects', async ({ page }) => {
  await connectCube(page);
  const menu = page.locator('.cube-menu');
  await expect(menu).toHaveCount(0);
  await cubeButton(page).click();
  await expect(menu).toContainText('Demo cube');
  await expect(menu).toContainText('Battery 100%');

  // A click outside closes it, and so does Esc, which then doesn't also cancel the solve.
  await page.locator('.digits').click();
  await expect(menu).toHaveCount(0);
  await page.evaluate(() => window.demoCube!.play('R U'));
  await startSolve(page);
  await cubeButton(page).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.locator('.hint')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.hint')).toBeVisible();

  await cubeButton(page).click();
  await menu.getByRole('button', { name: 'Disconnect' }).click();
  await expect(cubeButton(page)).toHaveText('Connect cube');
  await expect(menu).toHaveCount(0);
  await expect(page.locator('.connect-error')).toHaveCount(0);
});

test('"My cube is solved" during a solve stops it and marks it "Resynced"', async ({ page }) => {
  await connectCube(page);
  await page.evaluate(() => window.demoCube!.play("R U F' L"));
  await startSolve(page);
  await page.evaluate(() => window.demoCube!.play('D B'));
  await cubeButton(page).click();
  await page.getByRole('button', { name: 'My cube is solved' }).click();
  await expect(page.locator('.cube-menu')).toHaveCount(0);
  const rows = page.locator('.solve-list > li');
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.time')).toHaveText(/^\d+\.\d\d$/); // no penalty
  await rows.first().locator('.solve-row').click();
  await expect(page.locator('.solve-details')).toContainText('Resynced: splits may be off');
});

test('a failed connection says why under the bar', async ({ page }) => {
  await page.goto('/?demo');
  await page.evaluate(() => window.demoCube!.sleep(60));
  await cubeButton(page).click();
  await expect(page.locator('.connect-error')).toHaveText('Could not connect: Demo cube is asleep');
  await expect(cubeButton(page)).toHaveText('Connect cube');
});

test('the cube menu fits in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await connectCube(page);
  await cubeButton(page).click();
  await expect(page.locator('.cube-menu')).toBeInViewport({ ratio: 1 });
});

test('after leaving the timer page during a solve, the Timer link leads back', async ({ page }) => {
  await connectCube(page);
  await page.evaluate(() => window.demoCube!.play('R U'));
  await page.getByRole('link', { name: 'Debug page' }).click();
  await page.getByRole('link', { name: 'Timer' }).click();
  await startSolve(page);
  const timer = page.getByRole('link', { name: 'Timer' });
  await expect(timer).toBeDisabled();
  await page.goBack();
  await expect(page.locator('.subtitle')).toBeVisible();
  await expect(page.getByRole('link', { name: 'History' })).toBeDisabled();
  await timer.click();
  await expect(page.locator('.digits')).not.toHaveText('0.00');
  await expect(page.locator('.hint')).toHaveCount(0); // still running
  await page.keyboard.press('Space');
  await expect(page.locator('.solve-list > li')).toHaveCount(1);
});
