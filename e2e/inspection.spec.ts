import { expect, test, type Page } from '@playwright/test';
import { turnInspectionOn, waitForScramble } from './timerPage';

// Inspection: the band that changes color, and the cross under it, with the simulated cube (/?demo).

const band = (page: Page) => page.locator('.inspection');
const DARK = {
  surface: 'rgb(27, 34, 41)',
  notice: 'rgb(36, 91, 88)',
  accent: 'rgb(95, 212, 198)',
  wrong: 'rgb(255, 134, 176)',
};

/** Checks the whole band: its number, its words and its color. */
async function expectBand(
  page: Page,
  shown: { seconds: string; call: string; line: string; color: keyof typeof DARK },
) {
  await expect(page.locator('.inspection-line')).toHaveText(shown.line);
  await expect(page.locator('.inspection-call')).toHaveText(shown.call);
  await expect(page.locator('.inspection-seconds')).toHaveText(shown.seconds);
  await expect(band(page)).toHaveCSS('background-color', DARK[shown.color]);
}

interface Options {
  /** Connects the simulated cube, turned like this. */
  setup?: string;
  inspection?: boolean;
}

/** Opens the page with time standing still, moved only by the test. Inspection is on, unless told not to. */
async function open(page: Page, { setup, inspection = true }: Options = {}) {
  await page.clock.install();
  await page.goto('/?demo');
  await waitForScramble(page);
  if (inspection) await turnInspectionOn(page);
  if (setup !== undefined) {
    await page.evaluate((s) => {
      window.demoCube!.pause();
      window.demoCube!.setup(s);
    }, setup);
    await page.getByRole('button', { name: 'Connect cube' }).click();
    await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
    await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  }
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}

test('the band counts up and changes at 8, 12, 15 and 17 seconds', async ({ page }) => {
  await open(page);
  await page.keyboard.down('Space');
  await expectBand(page, {
    seconds: '0',
    call: '',
    line: 'Let go to start inspection',
    color: 'surface',
  });
  await page.keyboard.up('Space');
  await page.clock.runFor(7500);
  await expectBand(page, { seconds: '7', call: '', line: 'Look for the cross', color: 'surface' });
  await page.clock.runFor(1000);
  await expectBand(page, { seconds: '8', call: '8 seconds', line: '7 left', color: 'notice' });
  await page.clock.runFor(4000);
  await expectBand(page, { seconds: '12', call: '12 seconds', line: '3 left', color: 'accent' });
  await page.clock.runFor(3000);
  await expectBand(page, { seconds: '15', call: '+2', line: 'DNF after 17', color: 'wrong' });
  await page.clock.runFor(2000);
  await expectBand(page, { seconds: '', call: '', line: '', color: 'surface' });

  // The solve can still be started: a DNF.
  await page.keyboard.down('Space');
  await expect(page.locator('.inspection-line')).toHaveText('Keep holding');
  await expect(band(page)).toHaveCSS('border-top-color', 'rgb(238, 242, 245)');
  await page.clock.runFor(400);
  await expect(page.locator('.inspection-line')).toHaveText('Let go to start');
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
  await page.clock.runFor(1000);
  await page.keyboard.press('Space');
  await expect(page.locator('.solve-list .time').first()).toHaveText(/^DNF/);
});

test('the cross is under the band, and nothing scrolls at 1280×640', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await open(page, { setup: "F R U' B L2 D F' R2 U L' B2" });
  await page.keyboard.press('Space');
  const height = async () => (await band(page).boundingBox())!.height;
  const first = await height();
  for (const seconds of [1, 8, 4, 3, 2]) {
    await page.clock.runFor(seconds * 1000);
    await expect(page.locator('.step-title')).toHaveText(/^Cross, \d turns?$/);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(over).toBe(0);
    expect(await height()).toBe(first);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.scramble')).toBeVisible();

  // With the helper off there is only the band.
  await page.getByRole('button', { name: 'Helper on' }).click();
  await page.keyboard.press('Space');
  await expect(band(page)).toBeVisible();
  await expect(page.locator('.step-card')).toHaveCount(0);
});

test('without inspection the digits say when to let go', async ({ page }) => {
  await open(page, { inspection: false });
  await page.keyboard.down('Space');
  await expect(page.locator('.hint')).toHaveText('Keep holding');
  await expect(page.locator('.digits')).toHaveCSS('color', DARK.wrong);
  await page.clock.runFor(400);
  await expect(page.locator('.hint')).toHaveText('Let go to start');
  await expect(page.locator('.digits')).toHaveCSS('color', DARK.accent);
});
