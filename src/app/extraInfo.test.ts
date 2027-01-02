import { describe, expect, it } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { SOLVED, parseFaceTurn, type CubeState, type FaceTurn } from '../core/cube';
import { D, applyTurns, randomCrossDone, seededRandom, turnsOf } from '../core/f2l.fixture';
import { CROSS, F2L, OLL, PLL } from '../core/knownSolve.fixture';
import { bestCross } from '../core/cross';
import { newSolver, randomTurns } from '../core/solver.fixture';
import { COLOR_NAMES, LL_FRAMES, invertTurns } from '../core/moves';
import type { SavedSolve } from '../data/solve';
import { makeSolve } from '../data/testSolve.fixture';
import { extraInfo, turnsCopy } from './extraInfo';
import { record } from './recordSolve.fixture';
import { reviewSteps } from './solveReview';

const model = (alg: string) => alg.split(' ').map((turn) => parseFaceTurn(turn)!);
const [CROSS_TURNS, PAIR, SUNE, T_PERM] = [CROSS, F2L, OLL, PLL].map(model);
const lastLayer = (step: Parameters<typeof algorithmFor>[0], name: string) =>
  turnsOf(algorithmFor(step, name).alg, LL_FRAMES[0]);

const lineTexts = (solve: SavedSolve) =>
  extraInfo(solve).lines.map((l) => `${l.name} | ${l.about} | ${l.moves.join(' ')}`);
const names = (solve: SavedSolve) => extraInfo(solve).lines.map((l) => l.name);
const fact = (solve: SavedSolve, name: string) =>
  extraInfo(solve).facts.find((f) => f.name === name)?.value;

/** The turns that the lines say, read in the hold of each line. */
function turnsOfLines(solve: SavedSolve): FaceTurn[] {
  return extraInfo(solve).lines.flatMap(({ about, moves }) => {
    const front = /, (\w+) in front$/.exec(about)![1];
    const frame = LL_FRAMES.find((f) => COLOR_NAMES[f.F] === front)!;
    return turnsOf(moves.join(' ').replace(/[()]/g, ''), frame);
  });
}

/** Every line lists as many moves as it says, they add up, and together they are the solve. */
function expectWhole(solve: SavedSolve, start: CubeState, turns: FaceTurn[]) {
  const { lines } = extraInfo(solve);
  let total = 0;
  for (const { about, moves } of lines) {
    const count = moves
      .join(' ')
      .replace(/\([^)]*\)/g, 'one')
      .split(' ')
      .filter((move) => !/^[xyz]/.test(move)).length;
    expect(about).toMatch(new RegExp(`^${count} turns?, `));
    total += count;
  }
  expect(fact(solve, 'Turns')).toBe(String(total));
  expect(applyTurns(start, turnsOfLines(solve))).toEqual(applyTurns(start, turns));
}

describe('all moves of a solve', () => {
  const turns = [...CROSS_TURNS, ...PAIR, ...SUNE, ...T_PERM];
  const solve = record(turns);

  it('has a line for each step with moves, in the hold of the step', () => {
    expect(lineTexts(solve)).toEqual([
      'Cross | 1 turn, green in front | F2',
      "Pair 4, green-orange | 3 turns, green in front | R U R'",
      expect.stringMatching(/^OLL corners \| 7 turns, \w+ in front \| R U R' U R U2 R'$/),
      expect.stringMatching(/^PLL \| 14 turns, \w+ in front \| R U R' U' R' F R2 /),
    ]);
    expectWhole(solve, applyTurns(SOLVED, invertTurns(turns)), turns);
  });

  it('gives the inspection, the moves and the moves per second', () => {
    expect(extraInfo({ ...solve, inspection: true, inspectionMs: 9210 }).facts).toEqual([
      { name: 'Inspection', value: '9.21 s' },
      { name: 'Turns', value: '25' },
      // 25 turns, one every 0.1 s; a penalty doesn't count.
      { name: 'Turns per second', value: '10.0' },
    ]);
    expect(fact(solve, 'Inspection')).toBe('off');
    const plus2 = { ...solve, penalty: { plus2s: 1, dnf: false } };
    expect(fact(plus2, 'Turns per second')).toBe('10.0');
  });

  it('has every case of a step', () => {
    const twice = [...lastLayer('oll-corners', 'H'), ...SUNE, ...T_PERM];
    expect(names(record(twice))).toEqual([
      'OLL corners, first case',
      'OLL corners, second case',
      'PLL',
    ]);
    expectWhole(record(twice), applyTurns(SOLVED, invertTurns(twice)), twice);
  });

  it('is copied with the scramble, a line for each step', () => {
    const lines = turnsCopy(solve).split('\n');
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 3)).toEqual([
      `Scramble: ${solve.scramble}`,
      'Cross, 1 turn, green in front: F2',
      "Pair 4, green-orange, 3 turns, green in front: R U R'",
    ]);
    // Without known steps, the one line the page shows.
    const [, ...rest] = turnsCopy({ ...solve, resynced: true }).split('\n');
    expect(rest).toEqual([expect.stringMatching(/^23 turns: F2 L D /)]);
  });

  it('counts U turns that cancel out before a case', () => {
    const solve = record([...CROSS_TURNS, ...PAIR, ...SUNE, ...D(1), ...D(3), ...T_PERM]);
    expect(lineTexts(solve).at(-1)).toMatch(/^PLL \| 15 turns, \w+ in front \| \(U U'\) R U R' /);
    expect(fact(solve, 'Turns')).toBe('26');
  });

  it('has the turns that belong to no case', () => {
    const last = (end: FaceTurn[]) => lineTexts(record([...CROSS_TURNS, ...PAIR, ...end])).at(-1);
    expect(last([...SUNE, ...D(3)])).toMatch(/^PLL \| 1 turn, \w+ in front \| U'$/);
    expect(last([...SUNE, ...T_PERM, ...D(1)])).toMatch(/^PLL, last turn \| 1 turn, .* \| U$/);
    const { lastLayer: _, ...old } = record(turns);
    expect(names({ ...old, format: 1 }).slice(-2)).toEqual(['OLL corners', 'PLL']);
    const start = applyTurns(SOLVED, model("F R U' B L2 D F' R2 U L' B2"));
    expect(names(record(model('R B'), start))).toEqual(['Cross']);
  });

  it('is written exactly as "Yours" in the review', () => {
    const wrong = [SUNE[0], ...turnsOf("F F'", LL_FRAMES[0]), ...SUNE.slice(1)];
    const slip = record([...CROSS_TURNS, ...PAIR, ...wrong, ...T_PERM]);
    const yours = reviewSteps(slip)
      .flatMap((step) => step.lines)
      .filter((line) => line.label.startsWith('Yours'));
    expect(extraInfo(slip).lines.map((l) => l.moves)).toEqual(yours.map((l) => l.moves));
  });

  it('has every turn of solves with a mistake', () => {
    const random = seededRandom(4);
    let mistakes = 0;
    for (let i = 0; i < 28; i++) {
      const solver = newSolver(random);
      if (i % 4 === 0) {
        solver.play(bestCross(solver.state));
        solver.play(randomTurns(random, 9)); // F2L can lose the cross too.
      }
      for (const stage of [2, 3]) {
        solver.solveF2l();
        solver.solveTo(stage);
        solver.play([...solver.nextStep().slice(0, i % 7), ...randomTurns(random, 2 + (i % 11))]);
      }
      solver.solveF2l();
      solver.solveTo(4);
      const solve = record(solver.all, solver.start);
      expectWhole(solve, solver.start, solver.all);
      if (names(solve).some((name) => name.endsWith(', mistake'))) mistakes++;
    }
    expect(mistakes).toBeGreaterThan(15);
  });

  it('has every turn of messy solves', () => {
    const random = seededRandom(9);
    const pick = (n: number) => Math.floor(random() * n);
    const junk = (n: number) =>
      Array.from({ length: n }, () => ({
        face: (['U', 'D', 'F', 'B', 'R', 'L'] as const)[pick(6)],
        amount: ([1, 2, 3] as const)[pick(3)],
      }));
    const cases = ['H', 'Pi', 'T', 'Antisune'];
    for (let i = 0; i < 60; i++) {
      const slip = junk(pick(4));
      const undone = [...slip, ...invertTurns(slip)];
      const done = [
        ...CROSS_TURNS,
        ...PAIR,
        ...(i % 2 ? lastLayer('oll-corners', cases[pick(4)]) : undone),
        ...undone,
        ...SUNE,
        ...undone,
        ...T_PERM,
        ...D(1),
      ];
      const start = applyTurns(SOLVED, invertTurns(done));
      expectWhole(record(done, start), start, done);
      const from = randomCrossDone(random);
      const stopped = junk(12);
      expectWhole(record(stopped, from), from, stopped);
    }
  });
});

describe('solves with something missing', () => {
  const solve = record([...CROSS_TURNS, ...model("L L D' R")]);

  it('a resynced one has one list as the cube reported it', () => {
    const info = extraInfo({ ...solve, resynced: true });
    expect(info.note).toBe('Written with white on top, green in front');
    expect(info.lines).toEqual([{ name: '', about: '4 turns', moves: ['F2', 'L2', "D'", 'R'] }]);
    expect(info.facts[1]).toEqual({ name: 'Turns', value: '4' });
    expect(extraInfo({ ...solve, splits: null }).lines).toHaveLength(1);
  });

  it('one without a cube has only the inspection, or says that there was no cube', () => {
    expect(extraInfo(makeSolve(0))).toEqual({
      facts: [],
      lines: [],
      note: 'No cube: total time only',
    });
    expect(extraInfo(makeSolve(0, { inspection: true, inspectionMs: 5000 }))).toEqual({
      facts: [{ name: 'Inspection', value: '5.00 s' }],
      lines: [],
      note: undefined,
    });
  });
});
