import { expect, test, type Page } from '@playwright/test';
import { SOLVED, applyAlg, formatFaceTurn, type FaceTurn } from '../src/core/cube';
import { bestCross, crossDistance, crossText } from '../src/core/cross';

// The Helper panel's cross view with the simulated cube (/?demo), spec
// docs/specs/v0.5-cross-panel.md.

const SCRAMBLE = "F R U' B L2 D F' R2 U L' B2 D' R F2 L U2 B' R'";
const panel = (page: Page) => page.locator('.helper');
const heading = (page: Page) => panel(page).locator('.f2l-heading');
const count = (n: number) => `Cross: ${n} ${n === 1 ? 'turn' : 'turns'}`;

async function open(page: Page, setup: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // Missing files are reported by URL below (see helper.spec.ts for the two known ones).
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
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.connection')).toContainText('Connected to Demo cube');
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  return errors;
}

const play = (page: Page, alg: string) => page.evaluate((a) => window.demoCube!.play(a, 60), alg);

test('a scrambled cube shows the shortest cross, for white down, green front', async ({ page }) => {
  const errors = await open(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  expect(plan.length).toBeGreaterThan(1);
  await expect(heading(page)).toHaveText(count(plan.length));
  await expect(panel(page)).toContainText('Hold white down, green front');
  await expect(panel(page).locator('.f2l-alg')).toHaveText(crossText(plan));
  expect(errors).toEqual([]);
});

test('following the shown cross counts down, then the F2L view appears', async ({ page }) => {
  const errors = await open(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  for (let i = 0; i < plan.length; i++) {
    await expect(heading(page)).toHaveText(count(plan.length - i));
    await expect(panel(page).locator('.f2l-alg')).toHaveText(crossText(plan.slice(i)));
    await play(page, formatFaceTurn(plan[i]));
  }
  await expect(heading(page)).toHaveText(/^F2L pair \d of 4/);
  await expect(panel(page)).not.toContainText('Hold white down');
  expect(errors).toEqual([]);
});

test('a different turn shows a cross with the right count for the new cube', async ({ page }) => {
  const errors = await open(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  await expect(heading(page)).toHaveText(count(plan.length));
  const other: FaceTurn = { face: plan[0].face === 'R' ? 'L' : 'R', amount: 1 };
  const after = applyAlg(SOLVED, `${SCRAMBLE} ${formatFaceTurn(other)}`);
  await play(page, formatFaceTurn(other));
  await expect(heading(page)).toHaveText(count(crossDistance(after)));
  await expect(panel(page).locator('.f2l-alg')).toHaveText(crossText(bestCross(after)));
  await expect(panel(page)).toContainText('Hold white down, green front');
  expect(errors).toEqual([]);
});
