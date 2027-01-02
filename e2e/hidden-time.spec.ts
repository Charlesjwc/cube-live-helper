import { expect, test, type Page } from '@playwright/test';
import { SCRAMBLE, SOLUTION, openWithCube, play, startSolve } from './demoCube';
import { setStore } from './setStore';
import { expectSolves, turnInspectionOn, waitForScramble } from './timerPage';

// The settings Hide the running time, and Beep at 8 s and 12 s.

const solving = (page: Page) => page.locator('.solve-screen');
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

async function turnOn(page: Page, setting: string) {
  await page.getByRole('link', { name: 'Settings' }).click();
  const row = page.getByRole('group', { name: setting, exact: true });
  await row.getByRole('button', { name: 'On', exact: true }).click();
  await page.getByRole('link', { name: 'Timer' }).click();
}

test('no time shows until the solve is finished', async ({ page }) => {
  await openWithCube(page);
  await play(page, SCRAMBLE, 20);
  await turnOn(page, 'Hide the running time');
  await startSolve(page);
  const turns = SOLUTION.split(' ');
  const expectNoTime = async () => {
    for (const width of [1440, 1024, 760]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(solving(page)).not.toHaveText(/\d\.\d/);
      await expect(page.locator('.solve-time')).toHaveCount(0);
      const stages = (await page.locator('.stages').boundingBox())!;
      expect(stages.width).toBe(width - 64);
    }
    await page.setViewportSize({ width: 1280, height: 640 });
    expect(await overflow(page)).toBe(0);
  };
  await expectNoTime();
  await play(page, turns.slice(0, 6).join(' '), 20);
  await expect(page.locator('.stage-done')).toHaveCount(2);
  await expect(page.locator('.stage').nth(1)).toContainText('skip');
  await expectNoTime();
  await play(page, turns.slice(6).join(' '), 20);
  await expectSolves(page, 1);
  await expect(page.locator('.digits')).toHaveText(/^\d\.\d\d$/);
  await expect(page.locator('.last-solve .stage-row-time').last()).toHaveText(/^\d\.\d\d$/);
});

test('a hidden PLL skip shows its turn but no time', async ({ page }) => {
  await openWithCube(page, 'D R');
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', { hideTime: true, stopWay: 'space' });
  await startSolve(page);
  await play(page, "R' D'");
  const pll = page.locator('.stage').last();
  await expect(pll.locator('.stage-time')).toHaveText('skip');
  await expect(pll.locator('.split-part')).toHaveText("U'");
  await expect(solving(page)).not.toHaveText(/\d\.\d/);
});

test('without a cube it says Solving, and every time is back after it', async ({ page }) => {
  await page.goto('/?demo');
  await waitForScramble(page);
  await turnOn(page, 'Hide the running time');
  await startSolve(page);
  await expect(solving(page)).toHaveText('Solving');
  await page.keyboard.press('Space');
  await expect(page.locator('.digits')).toHaveText(/^\d\.\d\d$/);
});

test('beeps once at 8 seconds and twice at 12', async ({ page }) => {
  // Write down each beep the page asks the browser for: its pitch, start and end.
  await page.addInitScript(() => {
    const beeps: number[][] = [];
    Object.assign(window, { beeps });
    const { start, stop } = OscillatorNode.prototype;
    OscillatorNode.prototype.start = function (at = 0) {
      beeps.push([this.frequency.value, at]);
      start.call(this, at);
    };
    OscillatorNode.prototype.stop = function (at = 0) {
      beeps.at(-1)!.push(at);
      stop.call(this, at);
    };
  });
  const beeps = () => page.evaluate(() => (window as unknown as { beeps: number[][] }).beeps);
  await page.clock.install();
  await page.goto('/?demo');
  await waitForScramble(page);
  await turnInspectionOn(page);
  await turnOn(page, 'Beep at 8 s and 12 s');
  await expect.poll(async () => (await beeps()).length, 'turning it on').toBe(1);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);

  await page.keyboard.press('Space');
  await page.clock.runFor(7900);
  expect(await beeps()).toHaveLength(1);
  await page.clock.runFor(200);
  await expect.poll(async () => (await beeps()).length).toBe(2);
  await page.clock.runFor(4000);
  await expect.poll(async () => (await beeps()).length).toBe(4);
  await page.clock.runFor(6000);
  const all = await beeps();
  expect(all).toHaveLength(4);
  for (const [pitch, start, end] of all) {
    expect(pitch).toBe(880);
    expect(end - start).toBeCloseTo(0.15);
  }
  expect(all[3][1] - all[2][2]).toBeCloseTo(0.15);
});
