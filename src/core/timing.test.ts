import { describe, expect, it } from 'vitest';
import { SOLVED, applyTurn, parseFaceTurn, type CubeState, type FaceTurn } from './cube';
import { stagesDone } from './stages';
import { computeSplits, countMoves, fitTimes, stageTime, type TimedTurn } from './timing';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from './knownSolve.fixture';

const turnsOf = (alg: string): FaceTurn[] =>
  alg
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => parseFaceTurn(t)!);

/** Play `alg` from `start`, recording stagesDone after each turn, with turns 100 ms apart. */
function play(start: CubeState, alg: string) {
  let s = start;
  const turns = turnsOf(alg).map((turn) => {
    s = applyTurn(s, turn);
    return { turn, done: stagesDone(s) };
  });
  const times = turns.map((_, i) => (i + 1) * 100);
  return { startDone: stagesDone(start), turns, times };
}

const scrambled = turnsOf(SCRAMBLE).reduce(applyTurn, SOLVED);

/** Halves written as two quarter turns: F2 -> F F, and so on. */
const asQuarters = (alg: string) => alg.replace(/([URFDLB])2/g, '$1 $1');

describe('computeSplits', () => {
  it('times each stage at the last turn of its part, with moves 1, 3, 7, 14', () => {
    const input = play(scrambled, [CROSS, F2L, OLL, PLL].join(' '));
    const splits = computeSplits(input);
    expect(splits).toEqual({
      cross: { at: 100, moves: 1 },
      f2l: { at: 400, moves: 3 },
      oll: { at: 1100, moves: 7 },
      pll: { at: 2500, moves: 14 },
    });
    expect(stageTime(splits, 'cross')).toBe(100);
    expect(stageTime(splits, 'f2l')).toBe(300);
    expect(stageTime(splits, 'oll')).toBe(700);
    expect(stageTime(splits, 'pll')).toBe(1400);
  });

  it('counts the same moves when half turns are played as two quarter turns', () => {
    const splits = computeSplits(play(scrambled, asQuarters([CROSS, F2L, OLL, PLL].join(' '))));
    expect(Object.values(splits).map((x) => x?.moves)).toEqual([1, 3, 7, 14]);
  });

  it('gives a skipped OLL the same time as F2L and 0 moves', () => {
    // Scrambled by undoing only the cross and F2L parts, so F2L, OLL and PLL finish together.
    const s0 = turnsOf("L D' L' F2").reduce(applyTurn, SOLVED);
    const splits = computeSplits(play(s0, `${CROSS} ${F2L}`));
    expect(splits.f2l).toEqual({ at: 400, moves: 3 });
    expect(splits.oll).toEqual({ at: 400, moves: 0 });
    expect(splits.pll).toEqual({ at: 400, moves: 0 });
  });

  it('gives a stage done at the start time 0 and 0 moves', () => {
    const s0 = turnsOf(F2L).reverse().map(invert).reduce(applyTurn, SOLVED);
    const splits = computeSplits(play(s0, F2L));
    expect(splits.cross).toEqual({ at: 0, moves: 0 });
    expect(splits.f2l).toEqual({ at: 300, moves: 3 });
  });

  it('leaves stages that were never reached as null', () => {
    const splits = computeSplits(play(scrambled, CROSS));
    expect(splits.cross).toEqual({ at: 100, moves: 1 });
    expect(splits.f2l).toBeNull();
    expect(splits.oll).toBeNull();
    expect(splits.pll).toBeNull();
    expect(stageTime(splits, 'f2l')).toBeNull();
  });

  it('keeps the first time of a stage that is broken and rebuilt', () => {
    // Cross done by F2, then broken by F and rebuilt by F'.
    const splits = computeSplits(play(scrambled, `${CROSS} F F'`));
    expect(splits.cross).toEqual({ at: 100, moves: 1 });
  });
});

function invert(t: FaceTurn): FaceTurn {
  return { face: t.face, amount: (4 - t.amount) as 1 | 2 | 3 };
}

describe('countMoves', () => {
  it('counts U U R as 2 moves', () => {
    expect(countMoves(turnsOf('U U R'), [])).toEqual([1, 1, 2]);
  });

  it("counts U U' as 1 move", () => {
    expect(countMoves(turnsOf("U U'"), [])).toEqual([1, 1]);
  });

  it('starts a new move after a stage end, even on the same face', () => {
    expect(countMoves(turnsOf('U U'), [0])).toEqual([1, 2]);
  });
});

describe('fitTimes', () => {
  const R: FaceTurn = { face: 'R', amount: 1 };
  const at = (hostTime: number | null, cubeTime: number | null): TimedTurn => ({
    turn: R,
    hostTime,
    cubeTime,
  });

  it('corrects a cube clock running 1% fast onto the host line', () => {
    // Host times are the true times plus a jittery Bluetooth delay; the cube clock is exact
    // but runs 1% fast and starts at 5000.
    const truth = [0, 300, 650, 1000, 1400, 2000];
    const delay = [40, 70, 35, 60, 45, 50];
    const turns = truth.map((t, i) => at(1000 + t + delay[i], 5000 + t * 1.01));
    const fitted = fitTimes(turns);
    // The gaps between turns come out as the true gaps, within a few ms.
    for (let i = 1; i < truth.length; i++) {
      expect(fitted[i] - fitted[i - 1]).toBeCloseTo(truth[i] - truth[i - 1], -1);
    }
    // And the line sits on the host times on average.
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(fitted)).toBeCloseTo(mean(turns.map((t) => t.hostTime!)), 6);
  });

  it('uses the host time for a turn with no cube time', () => {
    const fitted = fitTimes([at(100, 1000), at(200, 1100), at(250, null), at(300, 1200)]);
    expect(fitted[2]).toBe(250);
    expect(fitted[3]).toBeCloseTo(300, 6);
  });

  it("gives a turn with no times the previous turn's time", () => {
    expect(fitTimes([at(100, null), at(null, null), at(300, null)])).toEqual([100, 100, 300]);
  });

  it('gives a first turn with no times the next known time', () => {
    expect(fitTimes([at(null, null), at(200, null)])).toEqual([200, 200]);
  });

  it('falls back to host times when the slope is outside 0.95 to 1.05', () => {
    const turns = [at(100, 1000), at(200, 1200), at(300, 1400)]; // slope 0.5
    expect(fitTimes(turns)).toEqual([100, 200, 300]);
  });

  it('gives zeros when no turn has any time', () => {
    expect(fitTimes([at(null, null), at(null, null)])).toEqual([0, 0]);
  });
});
