import { expect, test, type Page } from '@playwright/test';
import { SOLVED, applyAlg, formatFaceTurn, type FaceTurn } from '../src/core/cube';
import { bestCross, crossDistance, crossText } from '../src/core/cross';
import { openPractice, play } from './demoCube';

// The cross step in Practice with the simulated cube (/?demo).

const SCRAMBLE = "F R U' B L2 D F' R2 U L' B2 D' R F2 L U2 B' R'";
const panel = (page: Page) => page.locator('.step-card');
const heading = (page: Page) => panel(page).locator('.step-title');
const count = (n: number) => `Cross, ${n} ${n === 1 ? 'turn' : 'turns'}`;

test('a scrambled cube shows the shortest cross, for white down, green front', async ({ page }) => {
  const errors = await openPractice(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  expect(plan.length).toBeGreaterThan(1);
  await expect(heading(page)).toHaveText(count(plan.length));
  await expect(panel(page)).toContainText('White on the bottom');
  await expect(panel(page).locator('.step-block')).toHaveText(['Hold in frontGreen']);
  await expect(panel(page).locator('.step-alg')).toHaveText(crossText(plan));
  expect(errors).toEqual([]);
});

test('following the shown cross counts down, then the F2L view appears', async ({ page }) => {
  const errors = await openPractice(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  for (let i = 0; i < plan.length; i++) {
    await expect(heading(page)).toHaveText(count(plan.length - i));
    await expect(panel(page).locator('.step-alg')).toHaveText(crossText(plan.slice(i)));
    await play(page, formatFaceTurn(plan[i]));
  }
  await expect(heading(page)).toHaveText(/^F2L pair \d of 4/);
  await expect(panel(page)).not.toContainText('White on the bottom');
  expect(errors).toEqual([]);
});

test('a different turn shows a cross with the right count for the new cube', async ({ page }) => {
  const errors = await openPractice(page, SCRAMBLE);
  const plan = bestCross(applyAlg(SOLVED, SCRAMBLE));
  await expect(heading(page)).toHaveText(count(plan.length));
  const other: FaceTurn = { face: plan[0].face === 'R' ? 'L' : 'R', amount: 1 };
  const after = applyAlg(SOLVED, `${SCRAMBLE} ${formatFaceTurn(other)}`);
  await play(page, formatFaceTurn(other));
  await expect(heading(page)).toHaveText(count(crossDistance(after)));
  await expect(panel(page).locator('.step-alg')).toHaveText(crossText(bestCross(after)));
  await expect(panel(page)).toContainText('White on the bottom');
  expect(errors).toEqual([]);
});
