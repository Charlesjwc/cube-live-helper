/**
 * Following your turns along an algorithm's path, shared by the last-layer tracker and the F2L
 * tracker (docs/TECH.md sections 3.6 and 3.8, spec docs/specs/v0.4-f2l-following.md).
 *
 * After each reported turn we compare cube **states**, not turn letters: where the new state is
 * on the algorithm's path (the state after each written step), we know how far you are.
 */

import { applyTurn, sameState, type CubeState, type Face } from './cube';
import { parseAlg, type AlgStep, type Frame } from './moves';

/** No turns for this long while off and the helper starts over from the cube as it is. */
export const PAUSE_RESTART_MS = 5000;

/** The algorithm's steps in a frame, and the state after each (path[0] is the start). */
export function pathOf(alg: string, frame: Frame, start: CubeState) {
  const { steps } = parseAlg(alg, frame);
  const path: CubeState[] = [start];
  for (const step of steps) path.push(step.turns.reduce(applyTurn, path[path.length - 1]));
  return { steps, path };
}

/** Move `done` past any rotation steps that follow it: they need no turn. */
export function skipRotations(steps: AlgStep[], done: number): number {
  let d = done;
  while (d < steps.length && steps[d].turns.length === 0) d++;
  return d;
}

/** The states reached by doing only part of a step's turns (never none, never all). */
export function partwayStates(from: CubeState, step: AlgStep): CubeState[] {
  const choices = step.turns.map((t) => (t.amount === 2 ? [0, 1, 2, 3] : [0, t.amount]));
  const out: CubeState[] = [];
  const full = step.turns.map((t) => t.amount as number);
  const walk = (i: number, picked: number[]) => {
    if (i === choices.length) {
      const none = picked.every((p) => p === 0);
      const all = picked.every((p, k) => p === full[k]);
      if (none || all) return;
      let s = from;
      picked.forEach((p, k) => {
        if (p !== 0) s = applyTurn(s, { face: step.turns[k].face, amount: p as 1 | 2 | 3 });
      });
      out.push(s);
      return;
    }
    for (const c of choices[i]) walk(i + 1, [...picked, c]);
  };
  walk(0, []);
  return out;
}

/**
 * Where `state` is on the path of the algorithm `alg` held in `frame`: the step reached, the same `done`
 * (with `partway`) when partway through the next step, or null when it is on neither.
 */
export function locate(
  alg: string,
  frame: Frame,
  start: CubeState,
  done: number,
  state: CubeState,
): { done: number; partway: boolean } | null {
  const { steps, path } = pathOf(alg, frame, start);
  const matches = path.flatMap((s, i) => (sameState(s, state) ? [i] : []));
  if (matches.length > 0) {
    // Closest to where you were; if two are as close, the later one.
    const best = matches.reduce((a, b) => (Math.abs(b - done) <= Math.abs(a - done) ? b : a));
    return { done: skipRotations(steps, best), partway: false };
  }
  const next = skipRotations(steps, done);
  if (
    next < steps.length &&
    partwayStates(path[next], partwayStep(steps, next)).some((s) => sameState(s, state))
  )
    return { done, partway: true };
  return null;
}

const OPPOSITE_FACE: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

/**
 * The step whose partway states are checked. Two neighbouring steps that each turn one face,
 * opposite faces (such as `U' D` or `F' f`), count as one, so doing them in either order or at
 * once is never wrong.
 */
export function partwayStep(steps: AlgStep[], next: number): AlgStep {
  const a = steps[next];
  const b = steps[next + 1];
  if (
    b &&
    a.turns.length === 1 &&
    b.turns.length === 1 &&
    OPPOSITE_FACE[a.turns[0].face] === b.turns[0].face
  ) {
    return { text: `${a.text} ${b.text}`, turns: [...a.turns, ...b.turns] };
  }
  return a;
}
