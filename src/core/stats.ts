/**
 * Statistics over saved solves: penalties applied to a time, best, and the csTimer-style
 * averages (ao5, ao12). Lists are newest first.
 */

import { STAGES, type Stage } from './stages';
import type { Penalty } from './timer';
import {
  SUB_STAGES,
  stageTime,
  subStageTime,
  type Splits,
  type SubSplits,
  type SubStage,
} from './timing';

export interface Timed {
  timeMs: number;
  penalty: Penalty;
}

/** The time that counts: DNF is Infinity, otherwise the time plus 2 s for each +2. */
export function effectiveMs(timeMs: number, penalty: Penalty): number {
  return penalty.dnf ? Infinity : timeMs + 2000 * penalty.plus2s;
}

/** The smallest time that isn't a DNF, or null when there is none. */
export function best(list: readonly Timed[]): number | null {
  const times = list.map((s) => effectiveMs(s.timeMs, s.penalty)).filter(Number.isFinite);
  return times.length ? Math.min(...times) : null;
}

/**
 * The average of the last `n` solves (ao5, ao12): drop the single best and single worst and
 * average the rest. A DNF counts as the worst, so one DNF is dropped; more than one makes the
 * whole average a DNF (Infinity). Fewer than `n` solves gives null.
 */
export function averageOf(list: readonly Timed[], n: number): number | null {
  if (list.length < n) return null;
  const times = list
    .slice(0, n)
    .map((s) => effectiveMs(s.timeMs, s.penalty))
    .sort((a, b) => a - b);
  if (times.filter((t) => t === Infinity).length > 1) return Infinity;
  const kept = times.slice(1, -1);
  return kept.reduce((sum, t) => sum + t, 0) / kept.length;
}

export interface WithSplits extends Timed {
  splits: Splits | null;
}

/** Mean time, stage times and moves over a set of solves; null where there is nothing to average. */
export interface SplitMeans {
  time: number | null;
  cross: number | null;
  f2l: number | null;
  oll: number | null;
  pll: number | null;
  moves: number | null;
}

/** The four stages' moves added up, only when all four splits exist; otherwise null. */
export function totalMoves(splits: Splits | null): number | null {
  if (!splits) return null;
  let total = 0;
  for (const stage of STAGES) {
    const split = splits[stage];
    if (!split) return null;
    total += split.moves;
  }
  return total;
}

/** The solves the means are over: the newest `n` (or all), without DNFs. */
function counted<T extends Timed>(list: readonly T[], n?: number): T[] {
  return (n === undefined ? list : list.slice(0, n)).filter((s) => !s.penalty.dnf);
}

/** The mean of the known values, or null when there are none. */
function mean(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/**
 * Plain means (nothing dropped, unlike ao12) over the solves, newest first; with `n`, only the
 * newest `n`. DNF solves are left out of every column. Each stage's mean is over the solves that
 * reached it (a skip counts as 0); moves over the solves with all four splits.
 */
export function splitMeans(list: readonly WithSplits[], n?: number): SplitMeans {
  const solves = counted(list, n);
  const stageMean = (stage: Stage) =>
    mean(solves.map((s) => (s.splits ? stageTime(s.splits, stage) : null)));
  return {
    time: mean(solves.map((s) => effectiveMs(s.timeMs, s.penalty))),
    cross: stageMean('cross'),
    f2l: stageMean('f2l'),
    oll: stageMean('oll'),
    pll: stageMean('pll'),
    moves: mean(solves.map((s) => totalMoves(s.splits))),
  };
}

export interface WithSubSplits extends WithSplits {
  sub: SubSplits | null;
}

/** The mean of each pair's and OLL step's own time, with the rules of splitMeans. */
export function subSplitMeans(
  list: readonly WithSubSplits[],
  n?: number,
): Record<SubStage, number | null> {
  const solves = counted(list, n);
  const means = {} as Record<SubStage, number | null>;
  for (const stage of SUB_STAGES) {
    means[stage] = mean(
      solves.map((s) => (s.splits && s.sub ? subStageTime(s.splits, s.sub, stage) : null)),
    );
  }
  return means;
}
