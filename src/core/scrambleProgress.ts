/**
 * How far you are with the scramble (docs/CUBE_LOGIC.md section 6). The scramble is followed like an
 * algorithm, by comparing cube states with its path: the cube after each turn, from solved.
 */

import { FACES, SOLVED, sameState, type CubeState, type Face, type FaceTurn } from './cube';
import { locate } from './follow';
import { invertTurns, simplifyTurns, type Frame } from './moves';
import { OFF_AFTER_UNDO_TURNS } from './tracker';

/** White on top, green in front: every face is where our model has it. */
const SCRAMBLE_HOLD = Object.fromEntries(FACES.map((face) => [face, face])) as Record<
  Face,
  Face
> satisfies Frame;

export interface ScrambleProgress {
  readonly scramble: string;
  readonly cube: CubeState;
  /**
   * `on`: the cube is on the path, or partway through the next turn. `wrong`: you left the path a
   * few turns ago. `lost`: the app doesn't know how you got here, or it was too long ago.
   */
  readonly kind: 'on' | 'wrong' | 'lost';
  /** The number of finished turns; 0 when lost. */
  readonly done: number;
  /** The turns since you were last on the path. */
  readonly since: readonly FaceTurn[];
  /** The turns to undo, for the screen: none before the first turn of the scramble was right. */
  readonly undo: readonly FaceTurn[];
}

/** Where the cube is with a new scramble. */
export function startScramble(scramble: string, cube: CubeState): ScrambleProgress {
  return onPath(scramble, cube, 0) ?? lost(scramble, cube);
}

/** After one turn; `cube` is the cube after it. */
export function scrambleTurn(
  before: ScrambleProgress,
  turn: FaceTurn,
  cube: CubeState,
): ScrambleProgress {
  const { scramble, done, kind } = before;
  const on = onPath(scramble, cube, done);
  if (on) return on;
  if (kind === 'lost') return lost(scramble, cube);
  const since = [...before.since, turn];
  const undo = simplifyTurns(invertTurns(since));
  if (undo.length > OFF_AFTER_UNDO_TURNS) return lost(scramble, cube);
  return { scramble, cube, kind: 'wrong', done, since, undo: done > 0 ? undo : [] };
}

/** The cube is seen again, and turns may have been missed. */
export function scrambleSeen(before: ScrambleProgress, cube: CubeState): ScrambleProgress {
  if (sameState(before.cube, cube)) return before;
  return onPath(before.scramble, cube, before.done) ?? lost(before.scramble, cube);
}

function onPath(scramble: string, cube: CubeState, done: number): ScrambleProgress | null {
  const at = locate(scramble, SCRAMBLE_HOLD, SOLVED, done, cube);
  return at && { scramble, cube, kind: 'on', done: at.done, since: [], undo: [] };
}

const lost = (scramble: string, cube: CubeState): ScrambleProgress => ({
  scramble,
  cube,
  kind: 'lost',
  done: 0,
  since: [],
  undo: [],
});
