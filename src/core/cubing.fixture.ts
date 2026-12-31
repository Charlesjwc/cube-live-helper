import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import type { CubeState } from './cube';

/**
 * Converts our cube state to cubing.js's own state object ("KPattern"), so the tests can compare
 * the two models. The app has its own copy in ui/toKPattern.ts, which explains the two tables: core
 * imports nothing from other folders, also in its tests.
 */
const EDGE_TO_CUBING = [1, 0, 3, 2, 5, 4, 7, 6, 8, 9, 11, 10];
const CORNER_TO_CUBING = [0, 3, 2, 1, 4, 5, 6, 7];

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
