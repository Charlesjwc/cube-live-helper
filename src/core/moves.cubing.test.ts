import { describe, expect, it } from 'vitest';
import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import { SOLVED, applyTurn, type CubeState } from './cube';
import { ALGORITHMS } from './algorithms';
import { LL_FRAMES, parseAlg } from './moves';

// cubing.js understands wide turns, slices and rotations itself. Holding the cube with yellow
// up and green in front is cubing.js's "z2" from its own white-up start; the other frames add
// y turns. If our reader translated a move wrongly, the two would disagree.

// The same conversion as in cube.cubing.test.ts (core tests import nothing from other folders).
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

const SETUP = ['z2', 'z2 y', 'z2 y2', "z2 y'"];
const UNDO = ['z2', "y' z2", 'y2 z2', 'y z2'];

describe('notation reader agrees with cubing.js', () => {
  it.each(ALGORITHMS.map((a) => [a.step, a.name, a.alg]))('%s %s', async (_s, _n, alg) => {
    const kpuzzle = await cube3x3x3.kpuzzle();
    LL_FRAMES.forEach((frame, i) => {
      const ours = parseAlg(alg, frame)
        .steps.flatMap((s) => s.turns)
        .reduce(applyTurn, SOLVED);
      const theirs = kpuzzle.defaultPattern().applyAlg(`${SETUP[i]} ${alg} ${UNDO[i]}`);
      expect(toKPattern(kpuzzle, ours).isIdentical(theirs)).toBe(true);
    });
  });

  it.each(["r U r' M2 E S'", "l' d2 b f' u r2", "Rw Uw' Fw2 Lw Dw Bw'", "M' E2 S x y' z2 R U"])(
    'agrees on %s (with the rotations undone)',
    async (alg) => {
      const kpuzzle = await cube3x3x3.kpuzzle();
      const { steps } = parseAlg(alg, LL_FRAMES[0]);
      const ours = steps.flatMap((s) => s.turns).reduce(applyTurn, SOLVED);
      // cubing.js moves the centers too: compare after turning the whole cube back so the centers
      // are home, by checking only that some whole-cube rotation matches.
      const rotations = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) =>
        ['', 'y', 'y2', "y'"].map((b) => `${a} ${b}`),
      );
      const theirs = kpuzzle.defaultPattern().applyAlg(`z2 ${alg}`);
      const match = rotations.some((r) =>
        toKPattern(kpuzzle, ours).isIdentical(theirs.applyAlg(r)),
      );
      expect(match).toBe(true);
    },
  );
});
