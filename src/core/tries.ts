/**
 * Every try at every step of a solve, in the order you made them (docs/CUBE_LOGIC.md section 3): when
 * an algorithm goes wrong and you redo F2L, that is OLL (a mistake), F2L and OLL again.
 *
 * Nothing here is saved: it is worked out from the starting cube and the turns.
 */

import { ALGORITHMS } from './algorithms';
import { recognize } from './cases';
import { SOLVED, between, sameState, type CubeState } from './cube';
import { partwayStates, partwayStep, pathOf, skipRotations } from './follow';
import { LL_FRAMES, turnU } from './moves';
import { STAGES, ollEdgesDone, stagesDone, type Stage } from './stages';

/** One try at a step: turns `from` to `to`, both included. A skip has none, so `to` is `from - 1`. */
export interface Try {
  stage: Stage;
  from: number;
  to: number;
  /** Started, not finished, and an earlier step was redone. */
  mistake: boolean;
}

/** A cross broken for this many turns in a row was lost, not opened for a moment by an insert. */
const CROSS_LOST_TURNS = 6;

/**
 * The tries, covering every turn once, up to the turn that first solves the cube. The last one may
 * be unfinished (`tryFinished`). `states` = the cube after each turn.
 */
export function stageTries(start: CubeState, states: readonly CubeState[]): Try[] {
  const done = states.map(stagesDone);
  const solvedAt = done.indexOf(4);
  const count = solvedAt < 0 ? states.length : solvedAt + 1;
  const tries: Try[] = [];
  /** The first turn of the try you are in, and its step (as an index in STAGES). */
  let from = 0;
  let step = 0;
  const end = (to: number, mistake = false) => {
    tries.push({ stage: STAGES[step], from, to, mistake });
    from = to + 1;
  };
  /** The steps that are done after turn `at`: the first one ends there, the others are skips. */
  const finish = (at: number) => {
    const reached = at < 0 ? stagesDone(start) : done[at];
    for (; step < reached; step++) end(at);
  };
  finish(-1);

  while (step < 4 && from < count) {
    if (step === 0) {
      const at = findFrom(from, count, (i) => done[i] >= 1);
      if (at === null) break;
      finish(at);
    } else if (step === 1) {
      const at = findFrom(from, count, (i) => done[i] >= 2);
      const lost = lostCross(done, from, at ?? count - 1);
      if (lost) {
        end(lost.broken, true);
        step = 0;
        finish(lost.repaired);
      } else if (at === null) break;
      else finish(at);
    } else {
      const at = findFrom(from, count, (i) => done[i] > step);
      const failed = failedTry(start, states, done, from, step, at ?? count);
      if (failed) {
        end(failed.last, true);
        // Then the cross, when it was lost too, and F2L. A cross lost once more after that is a
        // mistake of the new F2L.
        const lost = lostCross(done, from, failed.f2lAgain);
        if (lost) {
          step = 0;
          finish(lost.repaired);
        } else step = from > failed.f2lAgain ? 2 : 1; // The wrong turn itself can solve F2L again.
      } else if (at === null) break;
      else finish(at);
    }
  }
  if (step < 4 && from < count) end(count - 1);
  return tries;
}

/** Whether the step of a try was finished: only the last try may not be. */
export const tryFinished = (t: Try, states: readonly CubeState[]): boolean =>
  !t.mistake && (t.to < t.from || stagesDone(states[t.to]) > STAGES.indexOf(t.stage));

function findFrom(from: number, count: number, is: (i: number) => boolean): number | null {
  for (let i = from; i < count; i++) if (is(i)) return i;
  return null;
}

/**
 * Where the cross was lost and done again, in turns `from` to `to`; null when it wasn't. `broken` is
 * the turn that broke it, or `from` when it was broken before that.
 */
function lostCross(done: number[], from: number, to: number) {
  let broken: number | null = null;
  for (let i = from; i <= to; i++) {
    if (done[i] === 0) broken ??= i;
    else if (broken !== null) {
      if (i - broken >= CROSS_LOST_TURNS) return { broken, repaired: i };
      broken = null;
    }
  }
  return null;
}

/**
 * The first time that F2L was broken and solved again in an OLL or PLL that starts at `from`, before
 * turn `count`, when that was a mistake: its last turn, and the one that solved F2L again.
 */
function failedTry(
  start: CubeState,
  states: readonly CubeState[],
  done: number[],
  from: number,
  step: number,
  count: number,
): { last: number; f2lAgain: number } | null {
  /** Where F2L was solved during this try: every place an algorithm can start. */
  const starts = [from - 1];
  const at = (i: number) => (i < 0 ? start : states[i]);
  let broken = false;
  for (let i = from; i < count; i++) {
    if (done[i] < 2) broken = true;
    else if (broken) {
      broken = false;
      // An algorithm of your own: a PLL, or one that turned the OLL edges right.
      const ownWay =
        step === 3
          ? done[i] === 3 || solvedNext(states, done, i)
          : !ollEdgesDone(at(starts.at(-1)!)) && ollEdgesDone(at(i));
      if (!ownWay && !starts.some((s) => onPaths(at(s), at(i)) !== 0)) {
        const last = lastOfMistake(at, starts, i);
        // In OLL nothing is redone when the wrong turn itself solves F2L again.
        if (step === 3 || last < i) return { last, f2lAgain: i };
      }
      starts.push(i);
    }
  }
  return null;
}

/** After turn `i`, the cube is solved without OLL being done first. */
function solvedNext(states: readonly CubeState[], done: number[], i: number): boolean {
  const next = done.findIndex((d, j) => j > i && d >= 3);
  return next >= 0 && upToU(states[next], SOLVED);
}

/** The same cube, apart from U turns. */
const upToU = (a: CubeState, b: CubeState): boolean =>
  [0, 1, 2, 3].some((u) => sameState(turnU(a, u), b));

/**
 * The turn that left the algorithm of the case for good; when you never were on it, that of any other
 * algorithm; without one, the first turn after your U turns.
 */
function lastOfMistake(at: (i: number) => CubeState, starts: number[], f2lAgain: number): number {
  // What was done before F2L was last solved went well, so only look after that.
  const lastWhere = (is: (paths: number, start: number) => boolean) => {
    for (let i = f2lAgain - 1; i >= starts.at(-1)!; i--) {
      if (starts.some((s) => s <= i && is(onPaths(at(s), at(i)), s))) return i;
    }
    return null;
  };
  const cases = new Map(starts.map((s) => [s, caseBit(at(s))]));
  const last =
    lastWhere((paths, s) => (paths & cases.get(s)!) !== 0) ??
    lastWhere((paths) => (paths & ~AT_START) !== 0) ??
    lastWhere((paths) => paths !== 0)!;
  return last + 1;
}

// ---- which algorithms can have led from one state to another ------------------------------------

/**
 * The bit that says: not on an algorithm yet, only U turns were made. A number has 32 bits here, so there
 * is room for 31 algorithms: one more would get the bit of the first one, without an error.
 */
const AT_START = 1 << ALGORITHMS.length;

/** The bit of the algorithm for the case of this state; 0 when it has none. */
function caseBit(state: CubeState): number {
  const rec = recognize(state);
  if (rec === null || !('name' in rec)) return 0;
  return 1 << ALGORITHMS.findIndex((a) => a.step === rec.step && a.name === rec.name);
}

const keyOf = (s: CubeState) => [...s.cp, ...s.co, ...s.ep, ...s.eo].join('');

/**
 * Each state on the path of a last-layer algorithm that starts solved, in every hold, also partway
 * through a step, with a bit for each algorithm that passes it. What an algorithm does is the same from
 * any state, so one table is enough. Made at the first mistake (it takes a few milliseconds).
 */
let table: Map<string, number> | null = null;

function makeTable(): Map<string, number> {
  const made = new Map<string, number>();
  const add = (state: CubeState, bit: number) => {
    const key = keyOf(state);
    made.set(key, (made.get(key) ?? 0) | bit);
  };
  ALGORITHMS.forEach((algorithm, i) => {
    for (const frame of LL_FRAMES) {
      const { steps, path } = pathOf(algorithm.alg, frame, SOLVED);
      path.slice(1).forEach((state) => add(state, 1 << i));
      steps.forEach((_, done) => {
        const next = skipRotations(steps, done);
        if (next >= steps.length) return;
        partwayStates(path[next], partwayStep(steps, next)).forEach((s) => add(s, 1 << i));
      });
    }
  });
  made.set(keyOf(SOLVED), AT_START);
  return made;
}

/** The algorithms (as bits) whose path from `start`, after any U turn, passes `state`; 0 = none. */
function onPaths(start: CubeState, state: CubeState): number {
  table ??= makeTable();
  let bits = 0;
  for (let u = 0; u < 4; u++) bits |= table.get(keyOf(between(turnU(start, u), state))) ?? 0;
  return bits;
}
