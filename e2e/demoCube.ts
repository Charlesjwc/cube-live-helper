import { expect, type Page } from '@playwright/test';
import * as known from '../src/core/knownSolve.fixture';
import { waitForScramble } from './timerPage';

// Working the simulated cube (/?demo), shared by the browser tests.

/** The known solve: the cross, one pair, Sune and a T perm (our model's letters). */
export const SCRAMBLE = known.SCRAMBLE;
export const SOLUTION = [known.CROSS, known.F2L, known.OLL, known.PLL].join(' ');

/** As long as a scramble gets: 22 moves, all of them two characters. */
export const LONG_SCRAMBLE = Array.from({ length: 22 }, (_, i) => ['D2', "B'", 'U2'][i % 3]).join(
  ' ',
);

/** Turns the pretend cube through face turns. */
export const play = (page: Page, alg: string, everyMs = 60) =>
  page.evaluate(([a, ms]) => window.demoCube!.play(a, ms), [alg, everyMs] as const);

/** The errors on the page from here on; the list fills in as they come. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Presses Connect cube, and waits until the app knows the cube. */
export async function pressConnect(page: Page) {
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
}

/** Opens the timer page with a scramble, and connects a cube that turns only when told, turned like `setup`. */
export async function openWithCube(page: Page, setup = '') {
  await page.goto('/?demo');
  await page.evaluate((s) => {
    window.demoCube!.pause();
    window.demoCube!.setup(s);
  }, setup);
  await waitForScramble(page);
  await pressConnect(page);
}

/** Opens Practice with the cube turned like `setup`. Returns the errors, those in the console too. */
export async function openPractice(page: Page, setup: string): Promise<string[]> {
  const errors = collectErrors(page);
  page.on('console', (m) => {
    // A missing file is reported by its URL below instead. Two are known and not the
    // helper's: the browser's own favicon.ico request, and cubing.js's scramble worker, which
    // the dev server can't serve from its dependency cache (cubing.js then makes the scramble
    // without the worker).
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  page.on('response', (r) => {
    const known = r.url().endsWith('/favicon.ico') || r.url().endsWith('/search-worker-entry.js');
    if (r.status() >= 400 && !known) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto('/?demo');
  await page.evaluate((s) => {
    window.demoCube!.pause();
    window.demoCube!.setup(s);
  }, setup);
  await pressConnect(page);
  await page.getByRole('button', { name: 'Practice' }).click();
  return errors;
}

/** Holds space until the timer is ready, and lets go: the solve runs. */
export async function startSolve(page: Page) {
  await waitForScramble(page);
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
}
