import { expect, test, type Page } from '@playwright/test';

// Drives the connection test page with the simulated cube: turns, sticker checks, a dropped
// turn, sleeping and reconnecting, and finally compares the 3D cube with the pretend cube.

/** The value next to a label in the Reliability table. */
async function stat(page: Page, label: string): Promise<string> {
  return page.locator('.stats tr', { hasText: label }).locator('td').nth(1).innerText();
}

async function statNumber(page: Page, label: string): Promise<number> {
  return Number(await stat(page, label));
}

/**
 * True when the 3D cube's pieces equal the simulated cube's true state. The 3D cube is
 * cubing.js's, which numbers pieces differently, so the slot mapping from toKPattern.ts is used.
 */
async function cubeViewMatchesDemo(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const EDGE_TO_CUBING = [1, 0, 3, 2, 5, 4, 7, 6, 8, 9, 11, 10];
    const CORNER_TO_CUBING = [0, 3, 2, 1, 4, 5, 6, 7];
    type Orbit = { pieces: number[]; orientation: number[] };
    const player = document.querySelector('twisty-player') as unknown as {
      experimentalModel: {
        currentPattern: { get(): Promise<{ patternData: Record<string, Orbit> }> };
      };
    };
    const shown = (await player.experimentalModel.currentPattern.get()).patternData;
    const real = window.demoCube!.state();
    return (
      real.ep.every(
        (piece, slot) =>
          shown.EDGES.pieces[EDGE_TO_CUBING[slot]] === EDGE_TO_CUBING[piece] &&
          shown.EDGES.orientation[EDGE_TO_CUBING[slot]] === real.eo[slot],
      ) &&
      real.cp.every(
        (piece, slot) =>
          shown.CORNERS.pieces[CORNER_TO_CUBING[slot]] === CORNER_TO_CUBING[piece] &&
          shown.CORNERS.orientation[CORNER_TO_CUBING[slot]] === real.co[slot],
      )
    );
  });
}

test('the page follows the simulated cube, resyncs and reconnects', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/?demo#debug');
  await page.getByRole('combobox').selectOption('demo');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('.status')).toHaveText(/Connected to Demo cube/);

  // Turns arrive, and after a pause the sticker check passes.
  await expect.poll(() => statNumber(page, 'Turns')).toBeGreaterThan(3);
  await expect
    .poll(() => statNumber(page, 'Checks passed'), { timeout: 30_000 })
    .toBeGreaterThan(0);
  expect(await statNumber(page, 'Checks failed')).toBe(0);

  // A turn lost over Bluetooth: the next check fails and the page takes the cube's state.
  await page.evaluate(() => window.demoCube!.skipNextTurn());
  await expect.poll(() => statNumber(page, 'Checks failed'), { timeout: 30_000 }).toBe(1);
  await expect(page.locator('.cube-status')).toContainText('did NOT match the cube (resynced)');
  const passedBefore = await statNumber(page, 'Checks passed');
  await expect
    .poll(() => statNumber(page, 'Checks passed'), { timeout: 30_000 })
    .toBeGreaterThan(passedBefore);

  // The cube goes to sleep and the page reconnects by itself.
  await page.evaluate(() => window.demoCube!.sleep(4));
  await expect(page.locator('.status')).toHaveText(/Reconnecting/);
  await expect(page.locator('.status')).toHaveText(/Reconnected after/, { timeout: 30_000 });
  expect(await statNumber(page, 'Disconnects')).toBe(1);
  expect(await statNumber(page, 'Auto reconnects')).toBe(1);

  // Stop the cube and compare the 3D cube with the pretend cube once animations finish.
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect.poll(() => cubeViewMatchesDemo(page), { timeout: 10_000 }).toBe(true);

  expect(errors).toEqual([]);
});
