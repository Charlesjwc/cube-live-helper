import { expect, test, type Page } from '@playwright/test';
import { SCRAMBLE, SOLUTION, collectErrors, openWithCube, play } from './demoCube';
import { expectSolves, waitForScramble } from './timerPage';

// The settings Start and Stop: starting with a tap and a turn, a turn during inspection, and
// stopping only with space.

// Not made by playing a solution backwards, so the helper starts with the cross.
const REAL_SCRAMBLE = "R2 F D' L U2 B R' D2 F' L2 U B2 R D L' F2 U' R B' D";
const REAL_SOLUTION = "D' B R' U F2 L D' R' B2 U' L2 F D2 R B' U2 L' D F' R2";

/** How many pixels the page scrolls. */
const scrolls = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

const hint = (page: Page) => page.locator('.hint');
const line = (page: Page) => page.locator('.inspection-line');
const call = (page: Page) => page.locator('.inspection-call');
const time = (page: Page) => page.locator('.solve-time');
const pressSpace = (page: Page) => page.getByRole('status').filter({ hasText: 'Press space' });

/** Sets settings, such as { Start: 'Tap space' }, and goes back to the timer. */
async function set(page: Page, choices: Record<string, string>) {
  await page.getByRole('link', { name: 'Settings' }).click();
  for (const [name, value] of Object.entries(choices)) {
    const setting = page.getByRole('group', { name, exact: true });
    await setting.getByRole('button', { name: value, exact: true }).click();
  }
  await page.getByRole('link', { name: 'Timer' }).click();
}

/** Opens the page with the cube scrambled. */
async function open(page: Page, choices: Record<string, string>) {
  await page.setViewportSize({ width: 1280, height: 640 });
  const errors = collectErrors(page);
  await openWithCube(page);
  await play(page, SCRAMBLE, 20);
  await set(page, choices);
  return errors;
}

test('a tap gets the timer ready, and the first turn starts it', async ({ page }) => {
  const errors = await open(page, { Start: 'Tap space' });
  await expect(hint(page)).toHaveText('Tap space, then your next turn starts the timer');
  await page.keyboard.press('Space');
  await expect(hint(page)).toHaveText('Ready. Your next turn starts the timer');
  await expect(page.locator('.digits')).toHaveText('0.00');
  await expect(page.locator('.digits')).toHaveCSS('color', 'rgb(95, 212, 198)');
  await page.keyboard.press('Escape');
  await expect(hint(page)).toHaveText('Tap space, then your next turn starts the timer');

  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  await play(page, SOLUTION, 40);
  await expectSolves(page, 1);
  // The cross is the first turn, so it took no time.
  const stages = page.locator('.last-solve .stage-row-time');
  await expect(stages.first()).toHaveText('0.00');
  // 25 turns of 40 ms, without the wait before them.
  const total = parseFloat(await page.locator('.digits').innerText());
  expect(total).toBeGreaterThan(0.8);
  expect(total).toBeLessThan(1.5);

  // After a reload without a cube, space works as always.
  await page.reload();
  await waitForScramble(page);
  await page.keyboard.down('Space');
  await expect(page.locator('.hint')).toHaveText('Keep holding');
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});

test('a tap after inspection, and a turn too early is a DNF', async ({ page }) => {
  await open(page, { Start: 'Tap space', Inspection: 'On' });
  await expect(hint(page)).toHaveText('Tap space to start the inspection');
  await page.keyboard.press('Space');
  await expect(line(page)).toHaveText('Tap space when you are ready');
  const height = async () => (await page.locator('.inspection').boundingBox())!.height;
  const first = await height();
  await page.keyboard.press('Space');
  await expect(call(page)).toHaveText('Ready');
  await expect(line(page)).toHaveText('Your next turn starts the timer');
  expect(await height()).toBe(first);
  await play(page, SOLUTION, 20);
  await expectSolves(page, 1);
  await expect(page.locator('.digits')).not.toHaveText(/DNF/);

  await play(page, REAL_SCRAMBLE, 20);
  await page.keyboard.press('Space');
  await play(page, 'L');
  await expect(call(page)).toHaveText('DNF');
  await expect(line(page)).toHaveText('You turned the cube. You can change this after the solve');
  await expect(page.locator('.inspection')).toHaveCSS('background-color', 'rgb(255, 134, 176)');
  await expect(page.locator('.inspection-seconds')).toHaveText(/^\d$/);
  // The helper shows the cross from the cube as it is now.
  await expect(page.locator('.step-title')).toHaveText(/^Cross/);
  expect(await scrolls(page)).toBe(0);
  await page.keyboard.press('Space');
  await expect(line(page)).toHaveText('Your next turn starts the timer');
  await play(page, `L' ${REAL_SOLUTION}`, 20);
  await expectSolves(page, 2);
  await expect(page.locator('.digits')).toHaveText(/^DNF/);
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('.solve-result')).not.toHaveText(/DNF/);
});

for (const helper of ['On', 'Off']) {
  test(`only space stops the timer, helper ${helper}`, async ({ page }) => {
    await open(page, { Start: 'Tap space', Stop: 'Press space', 'Help during a solve': helper });
    await page.keyboard.press('Space');
    await play(page, SOLUTION, 20);
    await expect(pressSpace(page)).toHaveText('To stop the timerPress space');
    await expect(page.locator('.step-card')).toHaveCount(helper === 'On' ? 1 : 0);
    expect(await scrolls(page)).toBe(0);
    // The last step and the total go on.
    const pll = page.locator('.stage-time').last();
    const [before, pllBefore] = [await time(page).innerText(), await pll.innerText()];
    await expect(time(page)).not.toHaveText(before);
    await expect(pll).not.toHaveText(pllBefore);
    await page.waitForTimeout(500);
    await page.keyboard.press('Space');
    await expectSolves(page, 1);
    await expect(page.locator('.digits')).toHaveText(/^\d\.\d\d$/);
    expect(parseFloat(await page.locator('.digits').innerText())).toBeGreaterThan(0.9);
  });
}

test('a PLL skip goes on until you press space', async ({ page }) => {
  await open(page, { Start: 'Tap space', Stop: 'Press space' });
  await play(page, SOLUTION, 10);
  await play(page, 'D R', 20);
  await page.keyboard.press('Space');
  await play(page, "R' D'", 20);
  const pll = page.locator('.stage').last();
  await expect(pll.locator('.stage-time')).toHaveText('skip');
  await expect(pll.locator('.split-part')).toHaveText(/^U' \d\.\d\d$/);
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect(page.locator('.last-solve .stage-turns').last()).toHaveText(/^U' \d\.\d\d$/);
});
