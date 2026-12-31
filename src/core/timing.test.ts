import { describe, expect, it } from 'vitest';
import {
  SOLVED,
  applyTurn,
  formatFaceTurn,
  parseFaceTurn,
  type CubeState,
  type FaceTurn,
} from './cube';
import { stagesDone } from './stages';
import {
  SUB_STAGES,
  computeSplits,
  computeSubSplits,
  countMoves,
  fitTimes,
  groupMoves,
  isSkip,
  solveEnds,
  stageTime,
  statesAfter,
  subStageTime,
  type TimedTurn,
} from './timing';
import { algorithmFor } from './algorithms';
import { pairFrame } from './f2l';
import { applyTurns, turnsOf as algTurns } from './f2l.fixture';
import { LL_FRAMES, invertTurns } from './moves';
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

/** Both kinds of splits of `turns` from `start`, turns 100 ms apart. */
function subPlay(start: CubeState, turns: FaceTurn[]) {
  let s = start;
  const states = turns.map((turn) => (s = applyTurn(s, turn)));
  const times = turns.map((_, i) => (i + 1) * 100);
  const splits = computeSplits({
    startDone: stagesDone(start),
    turns: turns.map((turn, i) => ({ turn, done: stagesDone(states[i]) })),
    times,
  });
  const sub = computeSubSplits({ start, turns, states, times });
  const own = SUB_STAGES.map((stage) => subStageTime(splits, sub, stage));
  return { splits, sub, own };
}

describe('computeSubSplits', () => {
  // A solve with every part: the cross, a pair in each slot, and all three last-layer looks.
  const PARTS: FaceTurn[][] = [
    turnsOf('F2'),
    algTurns("R U R'", pairFrame(0)), // ends with our F'
    algTurns("F' U' F", pairFrame(1)), // starts with our F'
    algTurns("R U R'", pairFrame(2)),
    algTurns("R U2 R'", pairFrame(3)),
    algTurns(algorithmFor('oll-edges', 'Line').alg, LL_FRAMES[0]),
    algTurns(algorithmFor('oll-corners', 'Sune').alg, LL_FRAMES[0]),
    algTurns(algorithmFor('pll', 'T').alg, LL_FRAMES[0]),
  ];
  const all = PARTS.flat();
  const start = applyTurns(SOLVED, invertTurns(all));

  it('gives each pair and OLL step its own time and moves', () => {
    const { splits, sub, own } = subPlay(start, all);
    expect(splits).toEqual({
      cross: { at: 100, moves: 1 },
      f2l: { at: 1300, moves: 11 },
      oll: { at: 2600, moves: 13 },
      pll: { at: 4000, moves: 14 },
    });
    expect(sub).toEqual({
      pair1: { at: 400, moves: 3 },
      // Pair 1's last turn and pair 2's first are one move (F2), counted for pair 1.
      pair2: { at: 700, moves: 2 },
      pair3: { at: 1000, moves: 3 },
      pair4: { at: 1300, moves: 3 },
      ollEdges: { at: 1900, moves: 6 },
      ollCorners: { at: 2600, moves: 7 },
    });
    expect(own).toEqual([300, 300, 300, 300, 600, 700]);
  });

  it('adds up to F2L and OLL', () => {
    const { splits, sub, own } = subPlay(start, all);
    const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + b!, 0);
    const moves = SUB_STAGES.map((stage) => sub[stage]!.moves);
    expect(sum(own.slice(0, 4))).toBe(stageTime(splits, 'f2l'));
    expect(sum(own.slice(4))).toBe(stageTime(splits, 'oll'));
    expect(sum(moves.slice(0, 4))).toBe(splits.f2l!.moves);
    expect(sum(moves.slice(4))).toBe(splits.oll!.moves);
  });

  it('gives 0 and 0 to a pair that goes in on the same turn as another', () => {
    const turns = turnsOf("U R D' R' U'"); // the last turn brings two pairs home
    const { sub, own } = subPlay(applyTurns(SOLVED, invertTurns(turns)), turns);
    // Two pairs were home at the start.
    expect(sub.pair1).toEqual({ at: 0, moves: 0 });
    expect(sub.pair2).toEqual({ at: 0, moves: 0 });
    expect(sub.pair3).toEqual({ at: 500, moves: 5 });
    expect(sub.pair4).toEqual({ at: 500, moves: 0 });
    expect(own.slice(0, 4)).toEqual([0, 0, 500, 0]);
  });

  it('gives 0 and 0 to pairs home when the cross finishes, and to an OLL edge skip', () => {
    // The known solve: three pairs are home after the cross, and F2L ends with a Sune.
    const { sub, own } = subPlay(scrambled, turnsOf([CROSS, F2L, OLL, PLL].join(' ')));
    expect(sub).toEqual({
      pair1: { at: 100, moves: 0 },
      pair2: { at: 100, moves: 0 },
      pair3: { at: 100, moves: 0 },
      pair4: { at: 400, moves: 3 },
      ollEdges: { at: 400, moves: 0 },
      ollCorners: { at: 1100, moves: 7 },
    });
    expect(own).toEqual([0, 0, 0, 300, 0, 700]);
  });

  it('keeps the first time of a pair that is broken and rebuilt', () => {
    const [cross, pair1] = PARTS;
    const turns = [...cross, ...pair1, ...invertTurns(pair1), ...pair1];
    const { sub } = subPlay(start, turns);
    expect(sub.pair1).toEqual({ at: 400, moves: 3 });
    expect(sub.pair2).toBeNull();
  });

  it('has nulls after the last pair of a solve stopped during F2L', () => {
    const { sub, own } = subPlay(start, PARTS.slice(0, 3).flat());
    expect(sub.pair2).toEqual({ at: 700, moves: 2 });
    expect(own).toEqual([300, 300, null, null, null, null]);
    for (const stage of SUB_STAGES.slice(2)) expect(sub[stage]).toBeNull();
  });

  it('has only nulls when the cross was never done', () => {
    const { sub, own } = subPlay(start, turnsOf('R'));
    expect(Object.values(sub)).toEqual(Array(6).fill(null));
    expect(own).toEqual(Array(6).fill(null));
  });
});

describe('isSkip', () => {
  const split = (moves: number) => ({ at: 5000, moves });

  it('is a part with no turns and no time', () => {
    for (const part of ['cross', 'oll', 'pll', 'pair2', 'ollEdges'] as const) {
      expect(isSkip(part, 0, split(0), false)).toBe(true);
      expect(isSkip(part, 0, split(0), true)).toBe(true);
      expect(isSkip(part, null, null, false)).toBe(false);
    }
    expect(isSkip('oll', 450, split(1), false)).toBe(false);
    expect(isSkip('ollCorners', 450, split(0), false)).toBe(false);
  });

  it('is a PLL of at most one turn, unless turns are missing', () => {
    expect(isSkip('pll', 800, split(0), false)).toBe(true);
    expect(isSkip('pll', 450, split(1), false)).toBe(true);
    expect(isSkip('pll', 450, split(2), false)).toBe(false);
    expect(isSkip('pll', 800, split(0), true)).toBe(false);
    expect(isSkip('pll', 450, split(1), true)).toBe(false);
  });
});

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

describe('groupMoves', () => {
  const groups = (alg: string) =>
    groupMoves(turnsOf(alg)).map((move) => move.map(formatFaceTurn).join(' '));

  it('gives turns of one face in a row as one move', () => {
    expect(groups('R R')).toEqual(['R R']);
    expect(groups("F F'")).toEqual(["F F'"]);
    expect(groups('L R L')).toEqual(['L', 'R', 'L']);
    expect(groupMoves([])).toEqual([]);
  });

  it('agrees with countMoves without stage ends', () => {
    const turns = turnsOf([CROSS, F2L, OLL, PLL, "R R' R U U2 D"].join(' '));
    for (let n = 1; n <= turns.length; n++) {
      const part = turns.slice(0, n);
      expect(groupMoves(part)).toHaveLength(countMoves(part, []).at(-1)!);
      expect(groupMoves(part).flat()).toEqual(part);
    }
  });
});

describe('solveEnds', () => {
  it('finds where each stage and pair ended', () => {
    const turns = turnsOf([CROSS, F2L, OLL, PLL].join(' '));
    const ends = solveEnds(scrambled, turns, statesAfter(scrambled, turns));
    expect(ends.stages).toEqual([0, 3, 10, 24]);
    expect(ends.pairs).toEqual([0, 0, 0, 3]);
    expect(ends.ollEdges).toBe(3);
    expect(solveEnds(SOLVED, [], [])).toEqual({
      stages: [-1, -1, -1, -1],
      pairs: [-1, -1, -1, -1],
      ollEdges: -1,
      moveNumbers: [],
    });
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
