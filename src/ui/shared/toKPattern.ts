import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import type { CubeState } from '../../core/cube';

/**
 * Converts our cube state to cubing.js's own state object ("KPattern"), so the 3D cube can show
 * it. cubing.js numbers the pieces in a different order from ours, so these two tables say where
 * each of our slots is in cubing.js. The twist and flip numbers mean the same in both.
 *
 * Our edges:   UR UF UL UB DR DF DL DB FR FL BL BR
 * cubing.js:   UF UR UB UL DF DR DB DL FR FL BR BL
 * Our corners:   URF UFL ULB UBR DFR DLF DBL DRB
 * cubing.js:     UFR URB UBL ULF DRF DFL DLB DBR
 */
export const EDGE_TO_CUBING = [1, 0, 3, 2, 5, 4, 7, 6, 8, 9, 11, 10];
export const CORNER_TO_CUBING = [0, 3, 2, 1, 4, 5, 6, 7];

export function toKPattern(kpuzzle: KPuzzle, state: CubeState): KPattern {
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
