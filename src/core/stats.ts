/**
 * Statistics over saved solves: penalties applied to a time, best, and the csTimer-style
 * averages (ao5, ao12). Lists are newest first.
 */

import type { Penalty } from './timer';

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
