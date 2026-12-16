import { describe, expect, it } from 'vitest';
import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import { SOLVED, applyAlg, type CubeState } from './cube';

// cubing.js has its own, independent cube model. If our move tables had a mistake, the two would
// disagree here. cubing.js is only imported in this test file: core code itself imports nothing.

/**
 * Converts our cube state to cubing.js's own state object ("KPattern"), so the two models can
 * be compared. cubing.js numbers the pieces in a different order from ours, so these two tables
 * say where each of our slots is in cubing.js. The twist and flip numbers mean the same in both.
 *
 * Our edges:   UR UF UL UB DR DF DL DB FR FL BL BR
 * cubing.js:   UF UR UB UL DF DR DB DL FR FL BR BL
 * Our corners:   URF UFL ULB UBR DFR DLF DBL DRB
 * cubing.js:     UFR URB UBL ULF DRF DFL DLB DBR
 */
const EDGE_TO_CUBING = [1, 0, 3, 2, 5, 4, 7, 6, 8, 9, 11, 10];
const CORNER_TO_CUBING = [0, 3, 2, 1, 4, 5, 6, 7];

function toKPattern(kpuzzle: KPuzzle, state: CubeState): KPattern {
  const solved = kpuzzle.defaultPattern();
  const edges = { pieces: Array<number>(12), orientation: Array<number>(12) };
  const corners = { pieces: Array<number>(8), orientation: Array<number>(8) };
  state.ep.forEach((piece, slot) => {
    edges.pieces[EDGE_TO_CUBING[slot]] = EDGE_TO_CUBING[piece];
    edges.orientation[EDGE_TO_CUBING[slot]] = state.eo[slot];
  });
  state.cp.forEach((piece, slot) => {
    corners.pieces[CORNER_TO_CUBING[slot]] = CORNER_TO_CUBING[piece];
    corners.orientation[CORNER_TO_CUBING[slot]] = state.co[slot];
  });
  return new (solved.constructor as typeof KPattern)(kpuzzle, {
    ...solved.patternData,
    EDGES: edges,
    CORNERS: corners,
  });
}

const ALGS = [
  'U',
  'R',
  'F',
  'D',
  'L',
  'B',
  "U'",
  'R2',
  "R U R' U'",
  "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  "B2 D' L F2 U R' D2 B L' U2 F R2 D' B' L2 U' F' R D B2",
];

describe('agreement with cubing.js', () => {
  it.each(ALGS)('has the same pieces as cubing.js after %s', async (alg) => {
    const kpuzzle = await cube3x3x3.kpuzzle();
    const ours = toKPattern(kpuzzle, applyAlg(SOLVED, alg));
    const theirs = kpuzzle.defaultPattern().applyAlg(alg);
    expect(ours.isIdentical(theirs)).toBe(true);
  });
});
