/**
 * The 3D picture's setup and grey mask for the F2L view (spec docs/specs/v0.4-f2l-panel.md).
 * Kept apart from the React component so it can be tested without a browser.
 */

import { Alg } from 'cubing/alg';
import { LL_FRAMES, parseAlg, rotateFrame, type Frame } from '../core/moves';
import { PAIRS } from '../core/stages';
import { CORNER_TO_CUBING, EDGE_TO_CUBING } from './toKPattern';

const PRE_TEXT = ['', 'U', 'U2', "U'"];
const Y_TEXT = ['', 'y', 'y2', "y'"];

/** How many y turns take `from` to `to` (both yellow-up holds). */
function yTurns(from: Frame, to: Frame): number {
  const k = [0, 1, 2, 3].find((n) => {
    const f = rotateFrame(from, 'y', n);
    return f.F === to.F && f.U === to.U;
  });
  if (k === undefined) throw new Error('Not a y rotation');
  return k;
}

/**
 * The setup that draws the case as you hold it: a whole-cube rotation to the advised hold
 * (cubing.js starts white up, green front; z2 gives yellow up, green front, like our first
 * yellow-up hold), then the U turns and algorithm inverted. An algorithm with a rotation or a
 * d ends with the cube held another way (as it is when you finish it), so the picture starts
 * from that hold and the inverted algorithm brings it back to the advised one.
 */
export function pictureSetup(frame: Frame, pre: number, alg: string): string {
  const turns = [PRE_TEXT[pre], alg].filter(Boolean).join(' ');
  const hold = yTurns(LL_FRAMES[0], frame);
  const back = yTurns(frame, parseAlg(turns, frame).endFrame);
  return ['z2', Y_TEXT[hold], Y_TEXT[back], new Alg(turns).invert().toString()]
    .filter(Boolean)
    .join(' ');
}

/**
 * Which pieces are drawn in color: the 4 cross edges, the solved pairs and the shown pair. In
 * cubing.js the mask belongs to the pieces (it moves with them). Exported for the tests.
 */
export function pictureMask(pair: number, solvedPairs: number[]) {
  const colored = [pair, ...solvedPairs];
  const edges = new Set(
    [0, 1, 2, 3, ...colored.map((p) => PAIRS[p][1])].map((e) => EDGE_TO_CUBING[e]),
  );
  const corners = new Set(colored.map((p) => CORNER_TO_CUBING[PAIRS[p][0]]));
  const piece = (on: boolean, facelets: number) => ({
    facelets: Array<'regular' | 'ignored'>(facelets).fill(on ? 'regular' : 'ignored'),
  });
  return {
    orbits: {
      EDGES: { pieces: Array.from({ length: 12 }, (_, i) => piece(edges.has(i), 2)) },
      CORNERS: { pieces: Array.from({ length: 8 }, (_, i) => piece(corners.has(i), 3)) },
      CENTERS: { pieces: Array.from({ length: 6 }, () => piece(true, 4)) },
    },
  };
}
