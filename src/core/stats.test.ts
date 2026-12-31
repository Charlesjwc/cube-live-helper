import { describe, expect, it } from 'vitest';
import {
  averageOf,
  best,
  effectiveMs,
  moveMeans,
  skipCounts,
  splitMeans,
  subSplitMeans,
} from './stats';
import { NO_PENALTY } from './timer';

const ok = (s: number) => ({ timeMs: s * 1000, penalty: NO_PENALTY, resynced: false });
const dnf = (s: number) => ({ timeMs: s * 1000, penalty: { plus2s: 0, dnf: true } });
const plus2 = (s: number) => ({ timeMs: s * 1000, penalty: { plus2s: 1, dnf: false } });

describe('stats', () => {
  it('applies penalties', () => {
    expect(effectiveMs(10000, NO_PENALTY)).toBe(10000);
    expect(effectiveMs(10000, { plus2s: 2, dnf: false })).toBe(14000);
    expect(effectiveMs(10000, { plus2s: 1, dnf: true })).toBe(Infinity);
  });

  it('finds the best non-DNF time', () => {
    expect(best([ok(12), dnf(5), plus2(9)])).toBe(11000);
    expect(best([dnf(5)])).toBeNull();
    expect(best([])).toBeNull();
  });

  it('averages 5 without the best and worst', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8), ok(20)], 5)).toBe(12000);
  });

  it('counts one DNF as the worst', () => {
    expect(averageOf([ok(10), ok(12), dnf(1), ok(8), ok(14)], 5)).toBe(12000);
  });

  it('makes the average a DNF with two DNFs', () => {
    expect(averageOf([ok(10), dnf(12), dnf(1), ok(8), ok(14)], 5)).toBe(Infinity);
  });

  it('gives null with fewer solves than needed', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8)], 5)).toBeNull();
  });

  it('uses only the newest n solves', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8), ok(20), dnf(1), dnf(1)], 5)).toBe(12000);
  });

  it('averages 12', () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((s) => ok(s + 10));
    // Drop 11 and 22; the rest (12..21) average 16.5.
    expect(averageOf(list, 12)).toBe(16500);
  });
});

describe('splitMeans', () => {
  const split = (at: number, moves: number) => ({ at, moves });
  // Stage times 2, 8, 3, 2 s; 40 moves.
  const full = {
    cross: split(2000, 8),
    f2l: split(10000, 20),
    oll: split(13000, 7),
    pll: split(15000, 5),
  };
  const withSplits = (s: number, splits: typeof full | null, extra = {}) => ({
    ...ok(s),
    splits,
    ...extra,
  });

  it('averages time and stage times', () => {
    const solves = [
      withSplits(15, full),
      // Stage times 4, 10, 0 (skip), 6 s; 44 moves.
      withSplits(20, {
        cross: split(4000, 10),
        f2l: split(14000, 24),
        oll: split(14000, 0),
        pll: split(20000, 10),
      }),
    ];
    expect(splitMeans(solves)).toEqual({
      time: 17500,
      cross: 3000,
      f2l: 9000,
      oll: 3000, // the skip is left out
      pll: 4000,
    });
  });

  it('leaves out DNFs everywhere and solves without the cube from the splits', () => {
    const solves = [
      withSplits(15, full),
      withSplits(5, full, { penalty: { plus2s: 0, dnf: true } }),
      withSplits(25, null),
    ];
    expect(splitMeans(solves)).toEqual({
      time: 20000,
      cross: 2000,
      f2l: 8000,
      oll: 3000,
      pll: 2000,
    });
  });

  it('adds 2 s to the time for a +2', () => {
    expect(splitMeans([withSplits(15, full, { penalty: { plus2s: 1, dnf: false } })]).time).toBe(
      17000,
    );
  });

  it('leaves a stage never reached out of that column only', () => {
    const partial = { ...full, oll: null, pll: null };
    const m = splitMeans([withSplits(15, full), withSplits(20, partial as never)]);
    expect(m.cross).toBe(2000);
    expect(m.oll).toBe(3000);
  });

  it('uses only the newest n', () => {
    const list = [withSplits(10, null), withSplits(20, null), withSplits(90, null)];
    expect(splitMeans(list, 2).time).toBe(15000);
  });

  it('gives all nulls for an empty list', () => {
    expect(splitMeans([])).toEqual({
      time: null,
      cross: null,
      f2l: null,
      oll: null,
      pll: null,
    });
  });
});

describe('skips in the means', () => {
  const solve = (oll: number, ollMoves: number, pll: number, pllMoves: number) => ({
    ...ok(20),
    splits: {
      cross: { at: 2000, moves: 8 },
      f2l: { at: 10000, moves: 20 },
      oll: { at: 10000 + oll, moves: ollMoves },
      pll: { at: 10000 + oll + pll, moves: pllMoves },
    },
  });

  it('leaves out a PLL that only needed a U turn, in time and turns', () => {
    const list = [solve(3000, 7, 5000, 14), solve(0, 0, 450, 1), solve(2000, 9, 0, 0)];
    expect(splitMeans(list)).toMatchObject({ time: 20000, oll: 2500, pll: 5000 });
    expect(moveMeans(list)).toMatchObject({ oll: 8, pll: 14 });
    expect(skipCounts(list)).toEqual({ cross: 0, f2l: 0, oll: 1, pll: 2 });
    expect(skipCounts(list, 1).pll).toBe(0);
  });

  it('has nothing to average with only skips', () => {
    const list = [solve(3000, 7, 450, 1)];
    expect(splitMeans(list).pll).toBeNull();
    expect(moveMeans(list).pll).toBeNull();
  });

  it('counts the U turn of a resynced solve, and no skips of a DNF', () => {
    const skip = solve(3000, 7, 450, 1);
    expect(splitMeans([{ ...skip, resynced: true }]).pll).toBe(450);
    expect(skipCounts([{ ...skip, resynced: true }]).pll).toBe(0);
    expect(skipCounts([{ ...skip, penalty: { plus2s: 0, dnf: true } }]).pll).toBe(0);
  });
});

describe('moveMeans', () => {
  const split = (moves: number) => ({ at: 1000, moves });
  const solve = {
    ...ok(15),
    splits: { cross: split(8), f2l: split(20), oll: split(7), pll: split(5) },
  };

  it("averages each stage's moves over the solves that reached it, without skips", () => {
    const stopped = {
      ...ok(9),
      splits: { ...solve.splits, cross: split(4), oll: { at: 1000, moves: 0 }, pll: null },
    };
    const dnf = {
      ...solve,
      splits: { ...solve.splits, cross: split(50) },
      penalty: { plus2s: 0, dnf: true },
    };
    const list = [solve, stopped, dnf, { ...ok(9), splits: null }];
    expect(moveMeans(list)).toEqual({ cross: 6, f2l: 20, oll: 7, pll: 5 });
    expect(moveMeans(list, 1)).toEqual({ cross: 8, f2l: 20, oll: 7, pll: 5 });
    expect(moveMeans([])).toEqual({ cross: null, f2l: null, oll: null, pll: null });
  });
});

describe('subSplitMeans', () => {
  const split = (at: number, moves = 3) => ({ at, moves });
  const splits = {
    cross: split(2000),
    f2l: split(10000),
    oll: split(13000),
    pll: split(15000),
  };
  // Own times 1, 2, 2, 3 s, then 2 and 1 s.
  const sub = {
    pair1: split(3000),
    pair2: split(5000),
    pair3: split(7000),
    pair4: split(10000),
    ollEdges: split(12000),
    ollCorners: split(13000),
  };
  const solve = { ...ok(15), splits, sub };
  const means = (p1: number, p2: number, p3: number, p4: number, e: number, c: number) => ({
    pair1: p1,
    pair2: p2,
    pair3: p3,
    pair4: p4,
    ollEdges: e,
    ollCorners: c,
  });

  it("averages each part's own time, without skips", () => {
    // Pair 2 goes in with pair 1, and the edges are skipped.
    const skips = {
      ...solve,
      sub: { ...sub, pair2: split(3000, 0), ollEdges: split(10000, 0) },
    };
    expect(subSplitMeans([solve, skips])).toEqual(means(1000, 2000, 3000, 3000, 2000, 2000));
  });

  it('leaves out DNFs, and solves with no sub splits', () => {
    const slow = { ...splits, cross: split(0) };
    const list = [
      solve,
      { ...solve, splits: slow, penalty: { plus2s: 0, dnf: true } },
      { ...solve, splits: slow, sub: null },
      { ...ok(20), splits: null, sub: null },
    ];
    expect(subSplitMeans(list)).toEqual(means(1000, 2000, 2000, 3000, 2000, 1000));
  });

  it('leaves a part never reached out of that column only', () => {
    const stopped = { ...solve, sub: { ...sub, pair1: split(5000), pair2: null } };
    const m = subSplitMeans([solve, stopped]);
    expect(m.pair1).toBe(2000);
    expect(m.pair2).toBe(2000);
  });

  it('uses only the newest n', () => {
    const older = { ...solve, sub: { ...sub, pair1: split(9000) } };
    expect(subSplitMeans([solve, older], 1).pair1).toBe(1000);
    expect(subSplitMeans([solve, older]).pair1).toBe(4000);
  });

  it('gives all nulls for an empty list', () => {
    expect(Object.values(subSplitMeans([]))).toEqual(Array(6).fill(null));
  });
});
