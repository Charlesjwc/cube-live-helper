import { expect, test, type Page } from '@playwright/test';
import { algorithmFor } from '../src/core/algorithms';
import { formatFaceTurn, type FaceTurn } from '../src/core/cube';
import { LL_FRAMES, invertTurns, parseAlg } from '../src/core/moves';
import { setStore } from './setStore';

// The screen during a solve, and Practice, with the simulated cube (/?demo).

/** The known solve: the cross, one pair, Sune and a T perm (our model's letters). */
const SCRAMBLE = "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L' L D' L' F2";
const SOLUTION = "F2 L D L' L D L' D L D2 L' L D L' D' L' F L2 D' L' D' L D L' F'".split(' ');

const text = (turns: FaceTurn[]) => turns.map(formatFaceTurn).join(' ');
/** The turns the cube reports for an algorithm held with green in front, and their inverse. */
const turns = (alg: string) => parseAlg(alg, LL_FRAMES[0]).steps.flatMap((s) => s.turns);
const setupFor = (alg: string) => text(invertTurns(turns(alg)));

const SUNE = algorithmFor('oll-corners', 'Sune').alg;
const ANTISUNE = algorithmFor('oll-corners', 'Antisune').alg;
const LONG_PLL = algorithmFor('pll', 'Na').alg;

const title = (page: Page) => page.locator('.step-title');
const rows = (page: Page) => page.locator('.solve-list > li');
const play = (page: Page, alg: string, everyMs = 40) =>
  page.evaluate(([a, ms]) => window.demoCube!.play(a, ms), [alg, everyMs] as const);

async function connect(page: Page, setup: string) {
  await page.goto('/?demo');
  await page.evaluate((s) => {
    window.demoCube!.pause();
    window.demoCube!.setup(s);
  }, setup);
  await expect(page.locator('.scramble')).not.toHaveText('Generating scramble…', {
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
}

async function startSolve(page: Page) {
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toBeVisible();
}

test('the stages and their parts fill in during a solve', async ({ page }) => {
  await connect(page, SCRAMBLE);
  await startSolve(page);
  await expect(page.locator('.scramble')).toHaveCount(0);
  await expect(page.locator('.history')).toHaveCount(0);
  const stage = (state: string) => page.locator(`.stage-${state} .stage-box`);
  const parts = page.locator('.split-part');
  await expect(stage('now')).toHaveText(/^Cross \d+\.\d\d$/);
  await expect(stage('later')).toHaveText(['F2L ', 'OLL ', 'PLL ']);
  await expect(parts).toHaveCount(0);

  await play(page, SOLUTION.slice(0, 2).join(' ')); // the cross, and a turn of the pair
  await expect(stage('done')).toHaveText([/^Cross \d+\.\d\d$/]);
  await expect(stage('now')).toHaveText(/^F2L \d+\.\d\d$/);
  // Three pairs were in with the cross; the fourth counts up.
  await expect(parts).toHaveText(['1 skip', '2 skip', '3 skip', /^4 \d+\.\d\d$/]);
  const running = await parts.last().innerText();
  await expect(parts.last()).not.toHaveText(running);

  await play(page, SOLUTION.slice(2, 5).join(' ')); // the pair, and a turn of OLL
  await expect(stage('done')).toHaveCount(2);
  await expect(stage('now')).toHaveText(/^OLL \d+\.\d\d$/);
  await expect(parts).toHaveCount(6);
  await expect(parts.nth(4)).toHaveText('Edges skip');
  await expect(parts.nth(5)).toHaveText(/^Corners \d+\.\d\d$/);

  await play(page, SOLUTION.slice(5).join(' '));
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('.scramble')).toBeVisible();
});

test('"Start this step over" clears a wrong turn, and the solve goes on', async ({ page }) => {
  await connect(page, setupFor(SUNE));
  await startSolve(page);
  await expect(title(page)).toHaveText('OLL 2 of 2, Sune');
  const [first, second] = parseAlg(SUNE, LL_FRAMES[0]).steps.map((s) => text(s.turns));
  await play(page, `${first} ${second} F`);
  await expect(page.locator('.step-wrong')).toBeVisible();
  await page.getByRole('button', { name: 'Start this step over' }).click();
  await expect(page.locator('.step-wrong')).toHaveCount(0);
  // The turns broke the cross, so the helper goes back to it.
  await expect(title(page)).toHaveText(/^Cross, \d turns?$/);
  await expect(page.locator('.solve-time')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('Practice shows the steps, saves nothing, and Esc or the button ends it', async ({ page }) => {
  await page.goto('/?demo');
  const practice = page.getByRole('button', { name: 'Practice' });
  await expect(practice).toBeDisabled(); // it needs a cube
  await connect(page, SCRAMBLE);
  await page.getByRole('checkbox', { name: 'Helper' }).uncheck(); // Practice helps anyway
  await practice.click();
  await expect(page.getByRole('heading', { name: 'Practice, not timed' })).toBeVisible();
  await expect(title(page)).toHaveText('Cross, 1 turn');
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(page.locator('.solve-time')).toHaveCount(0);

  await play(page, SOLUTION.join(' '));
  await expect(title(page)).toHaveText('Solved');
  await expect(page.locator('.step-line')).toHaveText('Scramble the cube to practice again');
  await page.keyboard.press('Escape');
  await expect(page.locator('.scramble')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);

  await practice.click();
  await page.getByRole('button', { name: 'Back to timer' }).click();
  await expect(page.locator('.scramble')).toBeVisible();
  await page.reload();
  await expect(page.locator('.scramble')).toBeVisible(); // Practice isn't remembered
});

test('losing the cube says how to wake it, and disconnecting ends Practice', async ({ page }) => {
  await connect(page, setupFor(SUNE));
  await page.getByRole('button', { name: 'Practice' }).click();
  await page.evaluate(() => window.demoCube!.sleep(1));
  await expect(title(page)).toHaveText('Cube disconnected');
  await expect(page.locator('.step-line')).toHaveText(
    'Turn any side to wake it. The app reconnects by itself.',
  );
  await expect(title(page)).toHaveText('OLL 2 of 2, Sune', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Cube connected' }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.locator('.scramble')).toBeVisible();
});

test('a solve goes on with the time and the stages after a disconnect', async ({ page }) => {
  await connect(page, SCRAMBLE);
  await startSolve(page);
  await play(page, SOLUTION[0]);
  await page.getByRole('button', { name: 'Cube connected' }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.locator('.step-card')).toHaveCount(0);
  await expect(page.locator('.stage')).toHaveCount(4);
  await expect(page.locator('.solve-time')).toHaveCSS('font-size', '230px');
});

test('with the helper off or without a cube only the time shows', async ({ page }) => {
  await connect(page, SCRAMBLE);
  await page.getByRole('checkbox', { name: 'Helper' }).uncheck();
  await startSolve(page);
  await expect(page.locator('.step-card')).toHaveCount(0);
  await expect(page.locator('.stage')).toHaveCount(4);
  await expect(page.locator('.solve-time')).toHaveCSS('font-size', '230px');
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: 'Helper' }).check();
  await page.getByRole('button', { name: 'Cube connected' }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await startSolve(page);
  await expect(page.locator('.step-card')).toHaveCount(0);
  await expect(page.locator('.stage')).toHaveCount(0);
});

test('inspection shows the cross step', async ({ page }) => {
  await connect(page, SCRAMBLE);
  await page.getByRole('checkbox', { name: 'Inspection' }).check();
  await expect(page.locator('.step-card')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(title(page)).toHaveText('Cross, 1 turn');
  await page.keyboard.press('Escape');
  await expect(page.locator('.step-card')).toHaveCount(0);
});

/** Every kind of step: the setup, the turns after the start, and the title it then has. */
const STEPS: { setup: string; turns?: string; title: string | RegExp }[] = [
  { setup: "F R U' B L2 D F' R2 U L' B2", title: /^Cross, / },
  // Two pairs left, one of them stuck: the line with the other pairs.
  { setup: "F D F' R D R' D L D L' F D2 F'", title: /^F2L pair \d of 4, [a-z]+-[a-z]+$/ },
  { setup: "F D F' D L D L' F D F'", title: 'F2L pair 3 of 4, take a piece out' },
  { setup: setupFor(SUNE), turns: `${text(turns("R U R'"))} F`, title: 'OLL 2 of 2, Sune' },
  { setup: setupFor(ANTISUNE), turns: text(turns("R U R'")), title: 'OLL 2 of 2, Antisune' },
  { setup: setupFor(LONG_PLL), turns: `${text(turns('R U'))} F R`, title: 'PLL, Na' },
  { setup: setupFor(SUNE), turns: `${text(turns('R U'))} F R F R F R F R F`, title: /^Off/ },
  { setup: 'D', title: 'Last turn' },
];

test('no step scrolls at 1280×640', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  for (const step of STEPS) {
    await connect(page, step.setup);
    await startSolve(page);
    if (step.turns) await play(page, step.turns);
    await expect(title(page)).toHaveText(step.title);
    const size = await page.evaluate(() => {
      const { scrollHeight, scrollWidth } = document.documentElement;
      return { height: scrollHeight - innerHeight, width: scrollWidth - innerWidth };
    });
    expect(size, String(step.title)).toEqual({ height: 0, width: 0 });
    // Nothing sticks out of the card either.
    const inside = await page.locator('.step-card').evaluate((card) => {
      const bottom = card.getBoundingClientRect().bottom;
      return [...card.querySelectorAll('*')].every(
        (part) => part.getBoundingClientRect().bottom <= bottom,
      );
    });
    expect(inside, String(step.title)).toBe(true);
    await page.evaluate(() => localStorage.clear());
  }
});

test('the times of the parts are never cut off', async ({ page }) => {
  await connect(page, SCRAMBLE);
  await startSolve(page);
  // Every part took 12.34 s.
  const at = (n: number) => ({ at: 12_340 * n, moves: 5 });
  await setStore(page, '/src/app/timerStore.ts', 'useTimer', {
    liveSplits: { cross: at(1), f2l: at(5), oll: at(7), pll: null },
    liveSubSplits: {
      pair1: at(2),
      pair2: at(3),
      pair3: at(4),
      pair4: at(5),
      ollEdges: at(6),
      ollCorners: at(7),
    },
  });
  await expect(page.locator('.split-part').last()).toHaveText('Corners 12.34');
  for (const width of [1440, 1280, 1201, 1200, 901, 900, 480]) {
    await page.setViewportSize({ width, height: 800 });
    const cut = await page
      .locator('.stage-box, .split-part')
      .evaluateAll((boxes) =>
        boxes.filter((box) => box.scrollWidth > box.clientWidth).map((box) => box.textContent),
      );
    expect(cut, `${width} px`).toEqual([]);
  }
});
