import { expect, test, type Page } from '@playwright/test';
import { algorithmFor } from '../src/core/algorithms';
import { formatFaceTurn, type FaceTurn } from '../src/core/cube';
import { LL_FRAMES, invertTurns, parseAlg } from '../src/core/moves';

// The last-layer steps in Practice with the simulated cube (/?demo). Each test sets the
// pretend cube up as a last-layer case before connecting, so the first sticker read gives the
// case.

const GREEN = LL_FRAMES[0];
const text = (turns: FaceTurn[]) => turns.map(formatFaceTurn).join(' ');
/** The face turns the cube reports for an algorithm held with green in front. */
const reported = (alg: string) => parseAlg(alg, GREEN).steps.flatMap((s) => s.turns);
/** Each written step's reported turns, as text. */
const stepTexts = (alg: string) => parseAlg(alg, GREEN).steps.map((s) => text(s.turns));
/** Turns that make the case an algorithm solves, from solved (green in front). */
const setupFor = (alg: string) => text(invertTurns(reported(alg)));

const SUNE = algorithmFor('oll-corners', 'Sune').alg;
const ANTISUNE = algorithmFor('oll-corners', 'Antisune').alg;
const T_PERM = algorithmFor('pll', 'T').alg;

const panel = (page: Page) => page.locator('.step-card');

async function open(page: Page, setup: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
    if (r.status() >= 400 && !known) {
      errors.push(`${r.status()} ${r.url()}`);
    }
  });
  await page.goto('/?demo');
  await page.evaluate((s) => {
    window.demoCube!.pause();
    window.demoCube!.setup(s);
  }, setup);
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  await page.getByRole('button', { name: 'Practice' }).click();
  return errors;
}

const play = (page: Page, alg: string, everyMs = 60) =>
  page.evaluate(([a, ms]) => window.demoCube!.play(a, ms), [alg, everyMs] as const);

test('Sune is named and followed step by step to solved', async ({ page }) => {
  const errors = await open(page, setupFor(SUNE));
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Sune');
  await expect(panel(page).locator('.step-about')).toHaveText(
    'One yellow corner; the front-right yellow faces you: Sune',
  );
  await expect(panel(page).locator('.step-front strong')).toHaveText('Green');
  await expect(panel(page).locator('.step-bottom')).toHaveText('0 of 7 turns done');
  // Real spaces between the steps, so copying the algorithm reads right.
  expect(await panel(page).locator('.step-alg').textContent()).toBe(SUNE);
  await expect(
    panel(page).getByRole('img', { name: 'The case, as you hold the cube' }),
  ).toBeVisible();
  const written = SUNE.split(' ');
  const steps = stepTexts(SUNE);
  for (let i = 0; i < steps.length; i++) {
    await play(page, steps[i]);
    if (i < steps.length - 1) {
      await expect(panel(page).locator('.step-bottom')).toHaveText(`${i + 1} of 7 turns done`);
      await expect(panel(page).locator('.step-next')).toHaveText(written[i + 1]);
      await expect(panel(page).locator('.step-done')).toHaveCount(i + 1);
    }
  }
  await expect(panel(page)).toContainText('Solved');
  expect(errors).toEqual([]);
});

test('the picture shows the case as you hold it: Sune with green in front', async ({ page }) => {
  await open(page, setupFor(SUNE));
  const view = panel(page).locator('.cube-picture');
  await expect(view.locator('[data-sticker]')).toHaveCount(27);
  // Sune: all 4 top edges and the center yellow, and the corner at the front-left.
  const yellow = view.locator('[data-sticker^="top"][data-color="D"]');
  await expect(yellow).toHaveCount(6);
  await expect(view.locator('[data-sticker="top-6"]')).toHaveAttribute('data-color', 'D');
  // The front-right yellow faces you, and the first two layers are in: green, and orange or red
  // to the right (yellow on top, green in front: orange).
  await expect(view.locator('[data-sticker="front-2"]')).toHaveAttribute('data-color', 'D');
  await expect(view.locator('[data-sticker="front-4"]')).toHaveAttribute('data-color', 'F');
  await expect(view.locator('[data-sticker="right-4"]')).toHaveAttribute('data-color', 'L');

  // It is the case before you start: it stays while you follow the algorithm.
  await play(page, stepTexts(SUNE).slice(0, 2).join(' '));
  await expect(panel(page).locator('.step-bottom')).toHaveText('2 of 7 turns done');
  await expect(yellow).toHaveCount(6);
});

test('a U turn before starting changes the advised front', async ({ page }) => {
  // Sune with an extra U turn: the panel names a front that needs no U turn.
  await open(page, `${setupFor(SUNE)} D`);
  const hold = panel(page).locator('.step-front strong');
  await expect(hold).toHaveText(/^\w+$/);
  const before = await hold.innerText();
  await play(page, 'D');
  await expect(hold).not.toHaveText(before);
  await expect(hold).toHaveText(/^\w+$/);
  await expect(panel(page).locator('.step-wrong')).toHaveCount(0);
  await expect(panel(page).locator('.step-bottom')).toHaveText('0 of 7 turns done');
});

test('a wrong turn shows the undo, and undoing it clears the warning', async ({ page }) => {
  await open(page, setupFor(SUNE));
  const steps = stepTexts(SUNE);
  await play(page, `${steps[0]} ${steps[1]}`);
  await expect(panel(page).locator('.step-bottom')).toHaveText('2 of 7 turns done');
  await play(page, 'F');
  await expect(panel(page).locator('.step-wrong')).toHaveText("Wrong turnUndo withF'");
  await expect(panel(page).locator('.step-bottom')).toHaveText(
    '2 of 7 turns done. Undo turns are for green in front, yellow on top',
  );
  await play(page, "F'");
  await expect(panel(page).locator('.step-wrong')).toHaveCount(0);
  await expect(panel(page).locator('.step-bottom')).toHaveText('2 of 7 turns done');
  await play(page, steps.slice(2).join(' '));
  await expect(panel(page)).toContainText('Solved');
});

test('nine wrong turns go off the algorithm', async ({ page }) => {
  await open(page, setupFor(SUNE));
  const steps = stepTexts(SUNE);
  await play(page, `${steps[0]} ${steps[1]}`);
  await play(page, 'F R F R F R F R F');
  await expect(panel(page).locator('.step-title')).toHaveText('Off the algorithm');
  await expect(panel(page).locator('.step-line')).toHaveText(
    'Finish this step your way; the helper picks up when F2L is solved again, or when you stop turning for 5 seconds.',
  );
  // Undo everything: F2L is back and the helper picks the case up again.
  await play(page, `F' R' F' R' F' R' F' R' F' ${text(invertTurns(reported('R U')))}`);
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Sune');
});

test('a pause off the last-layer algorithm starts over', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, setupFor(SUNE));
  const steps = stepTexts(SUNE);
  // The first three steps (R U R'): the cross is whole again.
  await play(page, steps.slice(0, 3).join(' '));
  // 11 wrong turns that don't cancel and leave the cross intact (but not F2L): off.
  const wrongTurns = reported("L' U L U' B' U B U L' U' L");
  const wrong = text(wrongTurns);
  // Stop the page clock so the 5 seconds count only when the test says so.
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 100);
  const done = play(page, wrong, 10);
  await page.clock.runFor(200);
  await done;
  const off = panel(page).getByText('Off the algorithm');
  await expect(off).toBeVisible();
  await page.clock.runFor(4800);
  await expect(off).toBeVisible();
  await page.clock.runFor(300);
  await expect(off).toHaveCount(0);
  // Back to F2L with the cross intact: a pair to insert, not the cross.
  await expect(panel(page).locator('.step-title')).toHaveText(/^F2L pair /);
  // Undo the wrong turns and the algorithm's first three: the last layer names Sune again.
  const undo = text(invertTurns([...reported("R U R'"), ...wrongTurns]));
  const undone = play(page, undo, 10);
  await page.clock.runFor(1000);
  await undone;
  await page.clock.runFor(100);
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Sune');
  expect(errors).toEqual([]);
});

test("doing Sune's turns on an Antisune names the other case", async ({ page }) => {
  await open(page, setupFor(ANTISUNE));
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Antisune');
  const steps = stepTexts(SUNE);
  await play(page, steps.slice(0, 3).join(' '));
  await expect(panel(page).locator('.step-wrong')).toContainText(
    'That is the OLL 2 of 2: Sune algorithm; this case is OLL 2 of 2: AntisuneUndo with',
  );
});

test('T perm then the final U turn', async ({ page }) => {
  // A U turn after the T perm is left: the cube is one U from solved after it.
  await open(page, `D ${setupFor(T_PERM)}`);
  await expect(panel(page).locator('.step-title')).toHaveText('PLL, T');
  await expect(panel(page).locator('.step-front strong')).toHaveText('Green');
  await expect(panel(page).locator('.step-bottom')).toHaveText('0 of 14 turns done');
  await play(page, text(reported(T_PERM)), 40);
  await expect(panel(page).locator('.step-title')).toHaveText('Last turn');
  await expect(panel(page).locator('.step-block')).toHaveText("Turn the topU'");
  await play(page, "D'");
  await expect(panel(page).locator('.step-title')).toHaveText('Solved');
});

test('a full last layer: Line, Sune, T perm', async ({ page }) => {
  const line = algorithmFor('oll-edges', 'Line').alg;
  const all = `${line} ${SUNE} ${T_PERM}`;
  await open(page, setupFor(all));
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 1 of 2, Line');
  await play(page, text(reported(line)));
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Sune');
  // The hold is now known from Line, so the hold line keeps green.
  await expect(panel(page).locator('.step-front strong')).toHaveText('Green');
  await play(page, text(reported(SUNE)));
  await expect(panel(page).locator('.step-title')).toHaveText('PLL, T');
  await play(page, text(reported(T_PERM)), 40);
  await expect(panel(page).locator('.step-title')).toHaveText('Solved');
});

test('the tracker keeps running while no step is shown', async ({ page }) => {
  await open(page, setupFor(SUNE));
  await page.getByRole('button', { name: 'Back to timer' }).click();
  await expect(panel(page)).toHaveCount(0);
  await play(page, stepTexts(SUNE).slice(0, 3).join(' '));
  await page.getByRole('button', { name: 'Practice' }).click();
  await expect(panel(page).locator('.step-bottom')).toHaveText('3 of 7 turns done');
});

test('a scrambled cube shows the shortest cross', async ({ page }) => {
  const errors = await open(
    page,
    "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2",
  );
  await expect(panel(page).locator('.step-title')).toHaveText(/^Cross, \d turns?$/);
  expect(errors).toEqual([]);
});

test('a solved cube says solved, and a turn that breaks the cross shows the cross', async ({
  page,
}) => {
  await open(page, '');
  await expect(panel(page)).toContainText('Solved');
  await play(page, 'R');
  await expect(panel(page).locator('.step-title')).toHaveText('Cross, 1 turn');
  // Our R is your L when you hold white down, green front.
  await expect(panel(page).locator('.step-alg')).toHaveText("L'");
});

test('a new case read on a later connect restarts the helper', async ({ page }) => {
  await open(page, setupFor(SUNE));
  await expect(panel(page).locator('.step-title')).toHaveText('OLL 2 of 2, Sune');
  await page.getByRole('button', { name: 'Cube connected' }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  // While disconnected, the cube is turned: Sune solved, then a T perm set up.
  await page.evaluate(
    (s) => window.demoCube!.setup(s),
    `${text(reported(SUNE))} ${setupFor(T_PERM)}`,
  );
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await page.getByRole('button', { name: 'Practice' }).click();
  await expect(panel(page).locator('.step-title')).toHaveText('PLL, T');
  await expect(panel(page).locator('.step-bottom')).toHaveText('0 of 14 turns done');
});

test('a timed solve saves its last-layer cases, shown on its page after a reload', async ({
  page,
}) => {
  // The known solve: cross, F2L, Sune, T perm (our model's letters).
  const scramble = "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2";
  const solution = "F2 L D L' L D L' D L D2 L' L D L' D' L' F L2 D' L' D' L D L' F'";
  const errors = await open(page, scramble);
  await page.keyboard.press('Escape'); // back to the timer
  // No solve starts while the scramble is still being made.
  await expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', {
    timeout: 30_000,
  });
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
  await play(page, solution, 80);
  const rows = page.locator('.solve-list > li');
  await expect(rows).toHaveCount(1);
  await page.reload();
  await rows.first().locator('.solve-row').click();
  const step = page.locator('.review-step');
  for (const [name, title] of [
    ['Corners', 'Sune'],
    ['PLL', 'T'],
  ]) {
    await page.locator('.review-row', { hasText: name }).click();
    await expect(step.locator('.review-about')).toHaveText(title);
    await expect(step.locator('.review-verdict')).toHaveText('Right');
  }
  expect(errors).toEqual([]);
});
