/**
 * What you see of the cube the way you hold it: the stickers of the top, front and right side, for
 * the pictures (docs/CUBE_LOGIC.md section 5).
 */

import { CORNER_COLORS, EDGE_COLORS, SOLVED, applyTurn, type CubeState, type Face } from './cube';
import type { Auf } from './cases';
import { standardTurns } from './f2l';
import { invertTurns, type Frame } from './moves';
import { PAIRS } from './stages';

/** The three sides you see, 9 values each, read left to right and top to bottom. */
export interface View<T> {
  /** Read with the front at the bottom. */
  top: T[];
  front: T[];
  right: T[];
}

/** A sticker you see: its color, and the piece it is on. */
interface Sticker {
  color: Face;
  kind: 'center' | 'edge' | 'corner';
  piece: number;
}

/** For each side: your faces next to its first and last row, and to its first and last column. */
const SIDES = {
  top: { face: 'U', rows: ['B', 'F'], columns: ['L', 'R'] },
  front: { face: 'F', rows: ['U', 'D'], columns: ['L', 'R'] },
  right: { face: 'R', rows: ['U', 'D'], columns: ['F', 'B'] },
} as const;

/** The sticker on `faces[0]` of the piece that touches exactly these faces (of our model). */
function stickerAt(state: CubeState, faces: Face[]): Sticker {
  if (faces.length === 1) return { color: faces[0], kind: 'center', piece: 0 };
  const isCorner = faces.length === 3;
  const colors = isCorner ? CORNER_COLORS : EDGE_COLORS;
  const slot = colors.findIndex((slotFaces) => faces.every((face) => slotFaces.includes(face)));
  const piece = (isCorner ? state.cp : state.ep)[slot];
  const twist = (isCorner ? state.co : state.eo)[slot];
  const place = colors[slot].indexOf(faces[0]);
  const color = colors[piece][(place - twist + faces.length) % faces.length];
  return { color, kind: isCorner ? 'corner' : 'edge', piece };
}

function mapView<T>(state: CubeState, frame: Frame, value: (sticker: Sticker) => T): View<T> {
  const side = ({ face, rows, columns }: (typeof SIDES)[keyof typeof SIDES]) =>
    Array.from({ length: 9 }, (_, i) => {
      const row = Math.floor(i / 3);
      const column = i % 3;
      const yours: Face[] = [face];
      if (row !== 1) yours.push(rows[row / 2]);
      if (column !== 1) yours.push(columns[column / 2]);
      return value(
        stickerAt(
          state,
          yours.map((f) => frame[f]),
        ),
      );
    });
  return { top: side(SIDES.top), front: side(SIDES.front), right: side(SIDES.right) };
}

/** The colors you see when you hold the cube in `frame`. */
export function heldStickers(state: CubeState, frame: Frame): View<Face> {
  return mapView(state, frame, (sticker) => sticker.color);
}

/**
 * Which stickers of an F2L picture are drawn in color: the centers, the four cross edges and the
 * pieces of the given pairs, wherever they are. The rest is grey.
 */
export function f2lMask(state: CubeState, frame: Frame, pairs: number[]): View<boolean> {
  const corners = pairs.map((pair) => PAIRS[pair][0]);
  const edges = [0, 1, 2, 3, ...pairs.map((pair) => PAIRS[pair][1])];
  return mapView(state, frame, ({ kind, piece }) => {
    if (kind === 'center') return true;
    return (kind === 'corner' ? corners : edges).includes(piece);
  });
}

/** The position an algorithm with its U turn first solves: both undone on a solved cube. */
export function caseState(a: { pre: Auf; alg: string; frame: Frame }): CubeState {
  return invertTurns(standardTurns(a)).reduce(applyTurn, SOLVED);
}
