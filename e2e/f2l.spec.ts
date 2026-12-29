import { expect, test, type Page } from '@playwright/test';
import { F2L_CASES } from '../src/core/algorithms';
import { SOLVED, applyTurn, formatFaceTurn, type CubeState, type FaceTurn } from '../src/core/cube';
import { PAIR_NAMES, pairFrame, recognizePairs, type PairStatus } from '../src/core/f2l';
import { invertTurns, parseAlg } from '../src/core/moves';

// The F2L view with the simulated cube (/?demo). Each test sets the pretend cube
// up before connecting, built from the algorithms themselves: a case's turns in a pair's hold,
// inverted, from solved.

const text = (turns: FaceTurn[]) => turns.map(formatFaceTurn).join(' ');
/** The face turns the cube reports for an algorithm held for `pair`'s slot. */
const reported = (alg: string, pair: number) =>
  parseAlg(alg, pairFrame(pair)).steps.flatMap((s) => s.turns);
/** Each written step's reported turns, as text. */
const stepTexts = (alg: string, pair: number) =>
  parseAlg(alg, pairFrame(pair)).steps.map((s) => text(s.turns));
const caseAlg = (n: number) => F2L_CASES[n - 1].alg;
/** Turns that make case `n` for `pair`, from solved, then `after` (our face turns). */
const setupFor = (n: number, pair: number, after = '') =>
  [text(invertTurns(reported(caseAlg(n), pair))), after].filter(Boolean).join(' ');

const panel = (page: Page) => page.locator('.step-card');

async function open(page: Page, setup: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // Missing files are reported by URL below; the two known ones are not the helper's (see
    // helper.spec.ts).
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
  await page.getByRole('button', { name: 'Connect cube' }).click();
  await expect(page.getByRole('button', { name: 'Cube connected' })).toBeVisible();
  await expect(page.getByText('Waiting for the cube…')).toHaveCount(0);
  await page.getByRole('button', { name: 'Practice' }).click();
  return errors;
}

const play = (page: Page, alg: string, everyMs = 60) =>
  page.evaluate(([a, ms]) => window.demoCube!.play(a, ms), [alg, everyMs] as const);

/** The state after face-turn text, in Node, to plan the tests. */
const stateOf = (setup: string): CubeState =>
  setup
    .split(' ')
    .filter(Boolean)
    .reduce((s, t) => {
      const m = /^([URFDLB])(2|'|)$/.exec(t)!;
      return applyTurn(s, {
        face: m[1] as FaceTurn['face'],
        amount: m[2] === '' ? 1 : m[2] === '2' ? 2 : 3,
      });
    }, SOLVED);

test('one pair: case 17 in the green-red slot, followed to the end', async ({ page }) => {
  const errors = await open(page, setupFor(17, 0));
  await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 4 of 4, green-red');
  await expect(panel(page).locator('.step-about')).toHaveText(
    'Case 17, corner on top, white facing up',
  );
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontRed',
    'Turn the top firstNot needed',
  ]);
  const alg = panel(page).locator('.step-alg');
  expect(await alg.textContent()).toBe("R U2 R' U' R U R'");
  await expect(
    panel(page).getByRole('img', { name: 'F2L case, as you hold the cube' }),
  ).toBeVisible();
  // Grey: the 14 last-layer stickers around the top center and the 4 of the open slot, except the
  // 3 of the pair's corner and the 2 of its edge, which are both on top at the front-right.
  await expect(panel(page).locator('[data-sticker][data-color="grey"]')).toHaveCount(13);
  await expect(panel(page).locator('.step-bottom')).toBeEmpty();
  const steps = stepTexts(caseAlg(17), 0);
  for (let i = 0; i < steps.length - 1; i++) {
    await play(page, steps[i]);
    // The algorithm stays as it is: no progress, no highlighted turn.
    expect(await alg.textContent()).toBe("R U2 R' U' R U R'");
    await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 4 of 4, green-red');
  }
  await play(page, steps[steps.length - 1]);
  await expect(panel(page).locator('.step-title')).toHaveText('Solved');
  expect(errors).toEqual([]);
});

test('a U turn first: case 1 in the green-orange slot, then the U turn', async ({ page }) => {
  // Our D is your U with yellow on top: one D after the case needs a U' first.
  const errors = await open(page, setupFor(1, 1, 'D'));
  await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 4 of 4, green-orange');
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontGreen',
    "Turn the top firstU'",
  ]);
  expect(await panel(page).locator('.step-alg').textContent()).toBe("R U R'");
  // The U turn alone does not change the panel: the first turn that is not a U decides.
  await play(page, "D'");
  await page.waitForTimeout(300);
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontGreen',
    "Turn the top firstU'",
  ]);
  expect(await panel(page).locator('.step-alg').textContent()).toBe("R U R'");
  await play(page, text(reported("R U R'", 1)));
  await expect(panel(page)).toContainText('Solved');
  expect(errors).toEqual([]);
});

test("a folded U turn: case 3 needing U' shows R U' R'", async ({ page }) => {
  const errors = await open(page, setupFor(3, 0, 'D'));
  await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 4 of 4, green-red');
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontRed',
    'Turn the top firstNot needed',
  ]);
  expect(await panel(page).locator('.step-alg').textContent()).toBe("R U' R'");
  await play(page, text(reported("R U' R'", 0)));
  await expect(panel(page)).toContainText('Solved');
  expect(errors).toEqual([]);
});

test('starting with d: case 9 keeps its hold line and algorithm', async ({ page }) => {
  const errors = await open(page, setupFor(9, 0));
  const alg = caseAlg(9);
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontRed',
    'Turn the top firstNot needed',
  ]);
  expect(await panel(page).locator('.step-alg').textContent()).toBe(alg);
  const steps = stepTexts(alg, 0);
  // The d (reported as a turn of the yellow face), then the R'.
  for (const step of steps.slice(0, 2)) {
    await play(page, step);
    // Give the page time to handle the turn, then check nothing changed.
    await page.waitForTimeout(300);
    await expect(panel(page).locator('.step-block')).toHaveText([
      'Hold in frontRed',
      'Turn the top firstNot needed',
    ]);
    expect(await panel(page).locator('.step-alg').textContent()).toBe(alg);
  }
  await play(page, steps.slice(2).join(' '));
  await expect(panel(page)).toContainText('Solved');
  expect(errors).toEqual([]);
});

test('taking a stuck piece out another way than shown works too', async ({ page }) => {
  // The green-red and green-orange edges swapped: both pairs stuck, no case.
  const setup = "F D F' D L D L' D' F D F'";
  expect(recognizePairs(stateOf(setup))).toEqual([
    { pair: 0, kind: 'stuck', corner: null, edge: 1 },
    { pair: 1, kind: 'stuck', corner: null, edge: 0 },
    { pair: 2, kind: 'solved' },
    { pair: 3, kind: 'solved' },
  ]);
  const errors = await open(page, setup);
  await expect(panel(page).locator('.step-note')).toHaveText(
    'Green-orange: the edge is in the green-red slot.',
  );
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontRed',
    'Turn the top firstNot needed',
  ]);
  // The panel takes a piece out of the green-red slot; do the green-orange slot instead.
  await play(page, text(reported("R U R'", 1)));
  await expect(panel(page).locator('.step-note')).toHaveCount(0);
  await expect(panel(page).locator('.step-title')).toHaveText(/^F2L pair 3 of 4, [a-z]+-[a-z]+$/);
  await expect(panel(page).locator('.step-alg')).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test('six turns off the path go off the algorithm', async ({ page }) => {
  const errors = await open(page, setupFor(17, 0));
  const steps = stepTexts(caseAlg(17), 0);
  await play(page, steps[0]); // R with red in front is our F
  await expect(panel(page).locator('.step-title')).toBeVisible();
  // A side face that is neither the face just turned nor its opposite, with our D between.
  await play(page, 'L D L D L');
  await expect(panel(page).locator('.step-title')).toBeVisible();
  await play(page, 'D');
  await expect(panel(page).locator('.step-line')).toHaveText(
    'Finish this pair your way; the helper picks up when a pair is in, or when you stop turning for 5 seconds.',
  );
  // Undo it all and finish the pair: the helper picks up again.
  await play(page, `D' L' D' L' D' L' ${steps.slice(1).join(' ')}`);
  await expect(panel(page)).toContainText('Solved');
  expect(errors).toEqual([]);
});

test('a pause off the algorithm starts over', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, setupFor(17, 0));
  const off = panel(page).getByText('Off the algorithm');
  // Two own-way take-outs in solved slots: six turns off the path, the cross intact.
  await play(page, `${text(reported("R U R'", 1))} ${text(reported("R U R'", 2))}`);
  await expect(off).toBeVisible();
  // From here time moves only when the test says so.
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 100);
  /** Play turns while the clock is paused: the pretend cube waits 10 ms between turns. */
  const playPaused = async (alg: string) => {
    const done = play(page, alg, 10);
    await page.clock.runFor(100);
    await done;
  };
  // One R breaks the cross; a pause then starts over: the shortest cross is shown.
  await playPaused(text(reported('R', 3)));
  await expect(off).toBeVisible();
  await page.clock.runFor(6000);
  await expect(off).toHaveCount(0);
  await expect(panel(page).locator('.step-title')).toHaveText('Cross, 1 turn');
  // R' brings the cross back: the pairs are recognized at once, no pause needed.
  await playPaused(text(reported("R'", 3)));
  await expect(panel(page).locator('.step-title')).toHaveText(/^F2L pair \d of 4, [a-z]+-[a-z]+$/);
  expect(errors).toEqual([]);
});

test('a pause shorter than 5 seconds keeps it off', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, setupFor(17, 0));
  const off = panel(page).getByText('Off the algorithm');
  await play(page, `${text(reported("R U R'", 1))} ${text(reported("R U R'", 2))}`);
  await expect(off).toBeVisible();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 100);
  await page.clock.runFor(4800);
  await expect(off).toBeVisible();
  await page.clock.runFor(300);
  await expect(off).toHaveCount(0);
  await expect(panel(page).locator('.step-title')).toBeVisible();
  expect(errors).toEqual([]);
});

type CaseStatus = Extract<PairStatus, { kind: 'case' }>;

/** Two unsolved pairs, both cases with a different number of turns; the others solved. */
function twoPairSetup(): { setup: string; pairs: CaseStatus[] } {
  for (const a of [17, 5, 10, 21, 33]) {
    for (const b of [1, 3, 14, 25, 35]) {
      const setup = `${setupFor(a, 0)} ${setupFor(b, 2)}`;
      const pairs = recognizePairs(stateOf(setup))!;
      const cases = pairs.filter((p): p is CaseStatus => p.kind === 'case');
      const solved = pairs.filter((p) => p.kind === 'solved').length;
      if (cases.length === 2 && solved === 2 && cases[0].turns !== cases[1].turns) {
        return { setup, pairs: cases };
      }
    }
  }
  throw new Error('no two-pair setup found');
}

test('two pairs: the shorter is shown; doing the other switches to it', async ({ page }) => {
  const { setup, pairs } = twoPairSetup();
  const [shown, other] = [...pairs].sort((x, y) => x.turns - y.turns);
  const errors = await open(page, setup);
  await expect(panel(page).locator('.step-title')).toHaveText(
    `F2L pair 3 of 4, ${PAIR_NAMES[shown.pair]}`,
  );
  await expect(panel(page).locator('.step-about')).toHaveText(
    new RegExp(`^Case ${shown.f2lCase.number}, `),
  );
  await expect(panel(page).locator('.step-bottom')).toHaveText(
    `Other pairs: ${PAIR_NAMES[other.pair]} ${other.f2lCase.number} (${other.turns} turns)`,
  );
  // Do the other pair: your U turns first, then its algorithm.
  const turns = [
    ...Array<FaceTurn>(other.pre === 3 ? 1 : other.pre).fill({
      face: 'D',
      amount: other.pre === 3 ? 3 : 1,
    }),
    ...reported(other.alg, other.pair),
  ];
  await play(page, text(turns.slice(0, -1)));
  await expect(panel(page).locator('.step-title')).toContainText(PAIR_NAMES[other.pair]);
  await play(page, text(turns.slice(-1)));
  await expect(panel(page).locator('.step-title')).toContainText(
    `F2L pair 4 of 4, ${PAIR_NAMES[shown.pair]}`,
  );
  expect(errors).toEqual([]);
});

test('a stuck edge is named on the Other pairs line', async ({ page }) => {
  // Take the green-red pair out, then put it into the blue-red slot.
  const setup = [text(reported("R U R'", 0)), text(reported("U' R U R'", 3))].join(' ');
  const pairs = recognizePairs(stateOf(setup))!;
  expect(pairs[0]).toEqual({ pair: 0, kind: 'stuck', corner: null, edge: 3 });
  const errors = await open(page, setup);
  await expect(panel(page).locator('.step-bottom')).toContainText(
    'green-red: edge in the blue-red slot',
  );
  expect(errors).toEqual([]);
});

test('when every unsolved pair is stuck, an insert that takes a piece out is shown', async ({
  page,
}) => {
  // Three basic inserts that leave the green-red edge and the green-orange corner swapped.
  const setup = "F D F' D L D L' F D F'";
  expect(recognizePairs(stateOf(setup))).toEqual([
    { pair: 0, kind: 'stuck', corner: null, edge: 1 },
    { pair: 1, kind: 'stuck', corner: 0, edge: null },
    { pair: 2, kind: 'solved' },
    { pair: 3, kind: 'solved' },
  ]);
  const errors = await open(page, setup);
  await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 3 of 4, take a piece out');
  await expect(panel(page).locator('.step-note')).toHaveText(
    'Green-orange: the corner is in the green-red slot.',
  );
  await expect(panel(page).locator('.step-bottom')).toHaveText(
    'Other pairs: green-red: edge in the green-orange slot',
  );
  await expect(panel(page).locator('.step-block')).toHaveText([
    'Hold in frontRed',
    'Turn the top firstNot needed',
  ]);
  expect(await panel(page).locator('.step-alg').textContent()).toBe("R U' R'");
  await expect(
    panel(page).getByRole('img', { name: 'F2L case, as you hold the cube' }),
  ).toBeVisible();
  // Do the insert: the green-orange pair is a case now.
  await play(page, text(reported("R U' R'", 0)));
  await expect(panel(page).locator('.step-title')).toHaveText('F2L pair 3 of 4, green-orange');
  expect(errors).toEqual([]);
});

test('a scrambled cube shows the shortest cross, not an F2L pair', async ({ page }) => {
  const errors = await open(page, "F R U' B L2 D F' R2 U L' B2");
  await expect(panel(page).locator('.step-title')).toHaveText(/^Cross, \d turns?$/);
  await expect(panel(page)).not.toContainText('F2L pair');
  expect(errors).toEqual([]);
});
