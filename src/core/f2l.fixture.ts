/**
 * Test helpers for the F2L tests: the position each case solves, and random positions with the
 * cross done.
 */

import { SOLVED, applyTurn, type CubeState, type Face, type FaceTurn } from './cube';
import { F2L_CASES } from './algorithms';
import { invertTurns, parseAlg, type Frame } from './moves';
import { pairFrame } from './f2l';
import { PAIRS } from './stages';

/** The face turns the cube reports for an algorithm held in `frame`. */
export const turnsOf = (alg: string, frame: Frame): FaceTurn[] =>
  parseAlg(alg, frame).steps.flatMap((step) => step.turns);

export const applyTurns = (state: CubeState, turns: FaceTurn[]): CubeState =>
  turns.reduce(applyTurn, state);

/** `a` quarter turns of our D (your U). */
export const D = (a: number): FaceTurn[] =>
  a % 4 === 0 ? [] : [{ face: 'D', amount: (a % 4) as 1 | 2 | 3 }];

/** The position case `number` solves for `pair`, with `a` of your U turns applied after. */
export function casePosition(pair: number, number: number, a: number): CubeState {
  const f2lCase = F2L_CASES[number - 1];
  const start = applyTurns(SOLVED, invertTurns(turnsOf(f2lCase.alg, pairFrame(pair))));
  return applyTurns(start, D(a));
}

/** A small seeded random number generator (mulberry32), so failures can be repeated. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const SIDES: readonly Face[] = ['R', 'L', 'F', 'B'];

/**
 * A random position with the cross done: `pieces` random pieces, each either a turn of our D,
 * or X, a turn of our D, X' where X is a quarter turn of R, L, F or B.
 */
export function randomCrossDone(random: () => number, pieces = 30): CubeState {
  let s = SOLVED;
  const d = (): FaceTurn => ({ face: 'D', amount: (1 + Math.floor(random() * 3)) as 1 | 2 | 3 });
  for (let i = 0; i < pieces; i++) {
    if (random() < 0.5) {
      s = applyTurn(s, d());
    } else {
      const face = SIDES[Math.floor(random() * 4)];
      const amount = random() < 0.5 ? 1 : 3;
      s = applyTurns(s, [{ face, amount }, d(), { face, amount: (4 - amount) as 1 | 3 }]);
    }
  }
  return s;
}

/** The pair's corner and edge are home with twist and flip 0. */
export function pairSolved(s: CubeState, pair: number): boolean {
  const [c, e] = PAIRS[pair];
  return s.cp[c] === c && s.co[c] === 0 && s.ep[e] === e && s.eo[e] === 0;
}
