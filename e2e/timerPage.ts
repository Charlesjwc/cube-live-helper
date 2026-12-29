import { expect, type Page } from '@playwright/test';

/** The newest solves on the timer page (at most three). */
export const rows = (page: Page) => page.locator('.solve-list > li');

/** Waits until this many solves are saved, on the timer page. */
export const expectSolves = (page: Page, count: number) =>
  expect(page.getByRole('button', { name: `All ${count}`, exact: true })).toBeVisible();

export const waitForScramble = (page: Page) =>
  expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', { timeout: 30_000 });

/** Turns Inspection on in the settings: the timer page has no button for it before there is a cube. */
export async function turnInspectionOn(page: Page) {
  await page.getByRole('link', { name: 'Settings' }).click();
  const setting = page.getByRole('group', { name: 'Inspection', exact: true });
  await setting.getByRole('button', { name: 'On', exact: true }).click();
  await page.getByRole('link', { name: 'Timer' }).click();
}
