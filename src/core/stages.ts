/**
 * Which CFOP stages are done, from the cube state alone (docs/CUBE_LOGIC.md section 3).
 *
 * Colors in our model: the white center is U and yellow is D. You solve with white on the
 * bottom, so your top (yellow) is our D layer and the white cross is our U layer. The checks
 * below use our model's slot numbers (see cube.ts):
 *   corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
 *   edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR, 9 FL, 10 BL, 11 BR
 */

import { FACES, applyTurn, isSolved, type CubeState } from './cube';

export type Stage = 'cross' | 'f2l' | 'oll' | 'pll';
export const STAGES: readonly Stage[] = ['cross', 'f2l', 'oll', 'pll'];

/** The four white edges (our U layer edges) are home and not flipped. */
export function crossDone(s: CubeState): boolean {
  for (let slot = 0; slot < 4; slot++) {
    if (s.ep[slot] !== slot || s.eo[slot] !== 0) return false;
  }
  return true;
}

/** The F2L pairs: a white corner slot and the middle-layer edge slot beside it. */
export const PAIRS: readonly (readonly [corner: number, edge: number])[] = [
  [0, 8], // URF + FR
  [1, 9], // UFL + FL
  [2, 10], // ULB + BL
  [3, 11], // UBR + BR
];

/** The pair's corner and edge are home and turned the right way. */
export function pairHome(s: CubeState, pair: number): boolean {
  const [c, e] = PAIRS[pair];
  return s.cp[c] === c && s.co[c] === 0 && s.ep[e] === e && s.eo[e] === 0;
}

/** With the cross done, how many pairs are home (0 to 4); 0 when it is not done. */
export function pairsDone(s: CubeState): 0 | 1 | 2 | 3 | 4 {
  if (!crossDone(s)) return 0;
  return PAIRS.filter((_, pair) => pairHome(s, pair)).length as 0 | 1 | 2 | 3 | 4;
}

/** The cross is done, and all four corner-edge pairs are home and turned the right way. */
export function f2lDone(s: CubeState): boolean {
  return pairsDone(s) === 4;
}

/** F2L is done and the four yellow edges are turned the right way. */
export function ollEdgesDone(s: CubeState): boolean {
  return f2lDone(s) && s.eo.slice(4, 8).every((flip) => flip === 0);
}

/** F2L is done, and every top-layer piece has yellow facing up: the top is all yellow. */
export function ollDone(s: CubeState): boolean {
  if (!f2lDone(s)) return false;
  for (let i = 4; i < 8; i++) {
    if (s.co[i] !== 0 || s.eo[i] !== 0) return false;
  }
  return true;
}

/** Every piece is home: the cube is solved. */
export function pllDone(s: CubeState): boolean {
  return isSolved(s);
}

/**
 * How many stages are done, in order: 0 = not even the cross, 4 = solved. Each check includes
 * the ones before it, so this is the first one that fails.
 */
export function stagesDone(s: CubeState): 0 | 1 | 2 | 3 | 4 {
  if (!crossDone(s)) return 0;
  if (!f2lDone(s)) return 1;
  if (!ollDone(s)) return 2;
  if (!pllDone(s)) return 3;
  return 4;
}

/**
 * How far the cube is from solved: 0 when solved, 1 when a single face turn (quarter or half,
 * any of the 18) solves it, otherwise 'more'. Used for the penalty when the timer is stopped
 * with space on an unsolved cube.
 */
export function turnsFromSolved(s: CubeState): 0 | 1 | 'more' {
  if (isSolved(s)) return 0;
  for (const face of FACES) {
    for (const amount of [1, 2, 3] as const) {
      if (isSolved(applyTurn(s, { face, amount }))) return 1;
    }
  }
  return 'more';
}
