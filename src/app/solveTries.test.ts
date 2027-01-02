import { describe, expect, it } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { bestCross } from '../core/cross';
import { parseFaceTurn } from '../core/cube';
import { recognizePairs } from '../core/f2l';
import { seededRandom, turnsOf } from '../core/f2l.fixture';
import { CROSS, F2L, OLL, PLL } from '../core/knownSolve.fixture';
import { LL_FRAMES, withUFirst } from '../core/moves';
import { newSolver, randomTurns } from '../core/solver.fixture';
import type { SavedSolve } from '../data/solve';
import { extraInfo } from './extraInfo';
import { solveDetails } from './historyDetails';
import { record } from './recordSolve.fixture';
import type { ReviewStep } from './reviewMain';
import { splitHasMistake } from './solveFacts';
import { firstOpen, reviewSteps } from './solveReview';
import { solveText } from './solveText';
import { stepTries } from './solveTries';

const solveOf = (...algs: string[]) =>
  record(
    algs
      .join(' ')
      .split(' ')
      .map((turn) => parseFaceTurn(turn)!),
  );

/** Leaves the T case's algorithm after two turns, takes pairs out and puts them back another way. */
const SLIP = "L D L' D' F D' F' D R D2 R' D' F D' F' D R D' R' L D' L'";

const mainRows = (steps: ReviewStep[]) =>
  steps
    .filter((s) => s.main)
    .map((s) => [s.title, s.time, ...s.marks.map((m) => m.text)].join(' | '));
const lineTexts = (step: ReviewStep) => step.lines.map((l) => `${l.label}: ${l.moves.join(' ')}`);
const extraNames = (solve: SavedSolve) => extraInfo(solve).lines.map((l) => l.name);
const stepsLine = (solve: SavedSolve) =>
  solveText(solve, 1)
    .split('\n')
    .find((line) => line.startsWith('Steps'));

describe('a solve with a mistake in OLL', () => {
  const solve = solveOf(CROSS, F2L, SLIP, OLL, PLL);
  const steps = reviewSteps(solve);

  it('has a main row for each try, with its parts under it', () => {
    expect(mainRows(steps)).toEqual([
      'Cross | 0.10',
      'F2L | 0.30',
      'OLL, mistake | 0.20 | Mistake',
      'F2L, second time | 2.00',
      'OLL, second time | 0.70',
      'PLL | 1.40',
    ]);
    expect(steps.map((s) => s.name)).toEqual([
      ...['Cross', 'F2L', 'Pair 1, green-red', 'Pair 2, blue-orange', 'Pair 3, blue-red'],
      ...['Pair 4, green-orange', 'OLL', 'Edges', 'Corners', 'F2L', 'Pair 4, green-orange'],
      ...['OLL', 'Edges', 'Corners', 'PLL'],
    ]);
    expect(firstOpen(steps)).toBe(6);
  });

  it('shows the case that went wrong, how far you got and what you had to redo', () => {
    const [oll, , corners] = steps.slice(6);
    expect(oll).toMatchObject({
      about: 'T',
      verdict: 'Wrong turn after L. F2L broke and had to be redone',
    });
    expect(lineTexts(oll)).toEqual([
      "Standard, 8 turns: r U R' U' r' F R F'",
      'Yours, stopped after 2 turns: L U',
    ]);
    expect(oll.picture).toBeDefined();
    expect(corners).toMatchObject({
      title: 'OLL corners, mistake',
      time: '0.20',
      marks: [{ text: 'Mistake', wrong: true }],
      verdict: oll.verdict,
      lines: oll.lines,
    });
  });

  it('reviews the pair that came out from the cube as it was then', () => {
    const pair = steps[10];
    expect(pair).toMatchObject({ time: '2.00', about: 'Case 3, basic insert' });
    expect(pair.lines[1].label).toBe('Yours, 19 turns');
    expect(steps[13]).toMatchObject({ caseName: 'Sune', verdict: 'Right', time: '0.70' });
  });

  it('names the same tries in Extra info, History and the copied text', () => {
    expect(extraNames(solve)).toEqual([
      'Cross',
      'Pair 4, green-orange',
      'OLL corners, mistake',
      'F2L',
      'Pair 4, green-orange',
      'OLL corners',
      'PLL',
    ]);
    const blocks = solveDetails(solve);
    expect(blocks.map((b) => `${b.name}, ${b.turns}${b.wrong ? ' !' : ''}`)).toEqual([
      'Cross, 1 turn',
      'F2L, 3 turns',
      'OLL, mistake, 2 turns !',
      'F2L, 20 turns',
      'OLL, 7 turns',
      'PLL, 14 turns',
    ]);
    expect(blocks[0].rows[0]).toEqual({ name: 'Time', words: [], time: '0.10' });
    expect(blocks[2].rows[1]).toEqual({
      name: 'Corners',
      words: [
        { text: 'T', wrong: true },
        { text: 'mistake', wrong: true },
      ],
      time: '0.20',
    });
    expect(blocks[5].rows).toEqual([
      { name: 'Case', words: [{ text: 'T', wrong: false }], time: '1.40' },
    ]);
    expect(stepsLine(solve)).toBe(
      'Steps: Cross 0.10, F2L 0.30, OLL (mistake) 0.20, F2L 2.00, OLL 0.70, PLL 1.40',
    );
  });

  it('marks only the split that the mistake is in', () => {
    const marked = (s: SavedSolve) =>
      (['cross', 'f2l', 'oll', 'pll'] as const).filter((stage) => splitHasMistake(s, stage));
    expect(marked(solve)).toEqual(['oll']);
    const clean = solveOf(CROSS, F2L, OLL, PLL);
    expect(marked(clean)).toEqual([]);
    expect(stepsLine(clean)).toBeUndefined();
  });
});

it('counts the tries: two mistakes are followed by a third OLL', () => {
  const steps = reviewSteps(solveOf(CROSS, F2L, SLIP, SLIP, OLL, PLL));
  expect(mainRows(steps).map((row) => row.split(' | ')[0])).toEqual([
    ...['Cross', 'F2L', 'OLL, mistake', 'F2L, second time'],
    ...['OLL, second time, mistake', 'F2L, third time', 'OLL, third time', 'PLL'],
  ]);
});

it('shows the OLL case that went wrong when one came back during PLL', () => {
  // The algorithm of the H case by accident at the PLL, and then the case after it goes wrong.
  const random = seededRandom(2);
  const solver = newSolver(random);
  solver.solveF2l();
  solver.solveTo(3);
  solver.play(turnsOf(algorithmFor('oll-corners', 'H').alg, LL_FRAMES[0]));
  solver.play([...solver.nextStep().slice(0, 3), ...randomTurns(random, 6)]);
  solver.solveF2l();
  solver.solveTo(4);
  const solve = record(solver.all, solver.start);
  const steps = reviewSteps(solve);
  const at = steps.findIndex((s) => s.title === 'PLL, mistake');
  expect(steps.slice(0, at).filter((s) => s.marks.some((m) => m.text === 'Not finished'))).toEqual(
    [],
  );
  const [pll, ...parts] = steps.slice(at, at + 3);
  expect(parts.map((s) => [s.title, s.main])).toEqual([
    ['PLL, first case', false],
    ['PLL, second case, mistake', false],
  ]);
  expect(pll.lines).toEqual(parts[1].lines);
  expect(pll.lines[1].label).toMatch(/^Yours, stopped after /);
  const names = extraNames(solve);
  const wrong = names.indexOf('PLL, second case, mistake');
  expect(names[wrong - 1]).toBe('PLL, first case');
  const block = solveDetails(solve).find((b) => b.name === 'PLL, mistake')!;
  expect(block.rows.map((r) => r.name)).toEqual(['Case']);
  expect(block.rows[0].words.map((w) => w.text)).toEqual([
    expect.stringMatching(/^.+, then .+$/),
    'mistake',
  ]);
});

it('puts turns after the cube was solved on a line of their own', () => {
  const solve = solveOf(CROSS, F2L, SLIP, OLL, PLL);
  const late = { turn: 'D', at: solve.timeMs + 100 };
  const more = { ...solve, turns: [...solve.turns, late] };
  expect(extraNames(more).at(-1)).toBe('After the solve');
  expect(extraNames(more).slice(0, -1)).toEqual(extraNames(solve));
});

describe('a mistake in F2L, that loses the cross', () => {
  /** Loses the cross for longer than an insert does. */
  const LOSE_CROSS = "F R B U' L F2 R'";
  const solver = newSolver(seededRandom(5));
  solver.play(bestCross(solver.state));
  const pair = recognizePairs(solver.state)!.find((p) => p.kind === 'case')!;
  if (pair.kind !== 'case') throw new Error('no case');
  solver.play(turnsOf(withUFirst(pair.pre, pair.alg), pair.frame));
  const broken = solver.all.length;
  solver.play(LOSE_CROSS.split(' ').map((turn) => parseFaceTurn(turn)!));
  solver.solveF2l();
  solver.solveTo(4);
  const solve = record(solver.all, solver.start);
  const steps = reviewSteps(solve);

  it('has the cross and F2L once more, and says what broke', () => {
    expect(mainRows(steps).map((row) => row.split(' | ')[0])).toEqual([
      ...['Cross', 'F2L, mistake', 'Cross, second time', 'F2L, second time', 'OLL', 'PLL'],
    ]);
    const f2l = steps.find((s) => s.title === 'F2L, mistake')!;
    expect(f2l.verdict).toBe('The cross broke and had to be redone');
    expect(f2l.parts!.map((p) => p.name)).toEqual(['Pair 1', 'Pair 2, mistake']);
  });

  it('compares the second cross with the shortest from where it was broken', () => {
    const again = steps.find((s) => s.title === 'Cross, second time')!;
    const from = stepTries(solve)[2].range!.from;
    expect(from).toBe(broken + 1);
    expect(again.picture!.state).toEqual(solver.states[broken]);
    // Only that turn had to be undone.
    expect(again.lines[0].label).toBe('Shortest, 1 turn');
    expect(again.marks[0].text).toMatch(/^\d+ extra turns$/);
  });

  it('names the turns before the cross was lost', () => {
    const names = extraNames(solve);
    expect(names[0]).toBe('Cross');
    expect(names[1]).toMatch(/^Pair 1, /);
    expect(names.slice(2, 4)).toEqual(['F2L, mistake', 'Cross']);
    expect(names[4]).toMatch(/^Pair \d, /);
  });
});

describe('random mistakes', () => {
  /** A solve in which `count` random turns go wrong at step `stage`, after `done` right ones. */
  function withMistake(seed: number, stage: number, done: number, count: number): SavedSolve {
    const random = seededRandom(seed);
    const solver = newSolver(random);
    solver.solveF2l();
    solver.solveTo(stage);
    solver.play(solver.nextStep().slice(0, done));
    solver.play(randomTurns(random, count));
    solver.solveF2l();
    solver.solveTo(4);
    return record(solver.all, solver.start);
  }
  const solves = Array.from({ length: 120 }, (_, i) =>
    withMistake(i + 1, 2 + (i % 2), i % 6, 3 + (i % 9)),
  );
  const mistakes = solves.filter((s) => stepTries(s).some((t) => t.mistake));

  it('all tell which case went wrong and what was redone', () => {
    expect(mistakes.length).toBeGreaterThan(60);
    const seen = new Set<string>();
    for (const solve of mistakes) {
      for (const step of reviewSteps(solve)) {
        if (!step.marks.some((m) => m.text === 'Mistake')) continue;
        expect(step.lines.map((l) => l.label)).toEqual([
          expect.stringMatching(/^Standard, \d+ turns$/),
          expect.stringMatching(/^Yours, stopped after \d+ turns?$/),
        ]);
        const verdict =
          /^(Wrong turn after \S+|The first turn was wrong|Wrong turn after \(.+\))\. (.+) broke and had to be redone$/;
        expect(step.verdict).toMatch(verdict);
        const [, how, redone] = verdict.exec(step.verdict)!;
        seen.add(`${step.stage} ${how.split(' ')[0]} | ${redone}`);
      }
    }
    // Both steps, with and without the cross, and a first turn that was wrong.
    expect([...seen].sort()).toEqual([
      'oll The | The cross and F2L',
      'oll Wrong | F2L',
      'oll Wrong | The cross and F2L',
      'pll Wrong | F2L',
      'pll Wrong | The cross and F2L',
    ]);
  });

  it('name a last right turn that is in your turns, right before the wrong one', () => {
    for (const step of mistakes.flatMap(reviewSteps)) {
      const right = /^Wrong turn after (.+)\. /.exec(step.verdict)?.[1];
      if (right) expect(step.lines[1].moves.at(-2)).toBe(right);
    }
  });

  it('give every step done again its case and its time', () => {
    for (const solve of mistakes) {
      const steps = reviewSteps(solve);
      expect(steps.filter((s) => s.caseName === 'Not known')).toEqual([]);
      const tries = stepTries(solve);
      expect(steps.filter((s) => s.main && s.time !== '').map((s) => s.time)).toEqual(
        tries.map((t) => t.time),
      );
      for (const t of tries) {
        const sum = t.parts.reduce((ms, p) => ms + (p.end! - p.start!), 0);
        if (t.parts.length > 0) expect(sum).toBe(t.own);
      }
    }
  });
});
