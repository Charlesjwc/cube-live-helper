import { describe, expect, it } from 'vitest';
import { FACES, SOLVED, applyTurn, sameState, type Face } from '../core/cube';
import { F2L_CASES } from '../core/algorithms';
import { pairFrame, recognizePairs } from '../core/f2l';
import { casePosition } from '../core/f2l.fixture';
import { parseAlg, type Frame } from '../core/moves';
import { PAIRS } from '../core/stages';
import { pictureMask, pictureSetup } from './f2lPicture';

const IDENTITY = Object.fromEntries(FACES.map((f) => [f, f])) as Record<Face, Face>;

/** What cubing.js does with the setup, in our model: its face turns, and where it leaves you. */
function play(setup: string) {
  const { steps, endFrame } = parseAlg(setup, IDENTITY as Frame);
  const state = steps.flatMap((s) => s.turns).reduce(applyTurn, SOLVED);
  return { state, endFrame };
}

describe('the F2L picture setup', () => {
  it('draws every case in every slot, held as advised', () => {
    for (let pair = 0; pair < 4; pair++) {
      for (const c of F2L_CASES) {
        for (let a = 0; a < 4; a++) {
          const s = casePosition(pair, c.number, a);
          const status = recognizePairs(s)![pair];
          if (status.kind !== 'case') throw new Error('not a case');
          const { state, endFrame } = play(pictureSetup(status.frame, status.pre, status.alg));
          const label = `pair ${pair} case ${c.number} a ${a}`;
          // The cube ends in the advised hold: yellow up, the advised color in front.
          expect(endFrame.U, label).toBe(pairFrame(pair).U);
          expect(endFrame.F, label).toBe(pairFrame(pair).F);
          // And the pair's pieces are where the case has them (the picture shows a solved cube
          // around the pair). Cases 37 to 41 need no U turn, so a turned top layer is not drawn.
          if (c.number < 37 || a === 0) expect(sameState(state, s), label).toBe(true);
          const [corner, edge] = PAIRS[pair];
          const where = (x: typeof s) => {
            const cs = x.cp.indexOf(corner), es = x.ep.indexOf(edge); // prettier-ignore
            return [cs, x.co[cs], es, x.eo[es]];
          };
          expect(where(state), label).toEqual(where(s));
        }
      }
    }
  });

  it("starts from the algorithm's end hold for case 24 (y'), then inverts it", () => {
    expect(pictureSetup(pairFrame(1), 0, F2L_CASES[23].alg)).toBe(
      "z2 y' R' U R U' R' U R U2' R' U R y",
    );
    expect(pictureSetup(pairFrame(1), 0, "R U R'")).toBe("z2 R U' R'");
  });
});

describe('the F2L picture mask', () => {
  it('colors the cross edges, the solved pairs and the shown pair only', () => {
    const mask = pictureMask(0, [2]);
    const on = (orbit: 'EDGES' | 'CORNERS') =>
      mask.orbits[orbit].pieces.flatMap((p, i) => (p.facelets[0] === 'regular' ? [i] : []));
    // cubing.js order: edges UF UR UB UL DF DR DB DL FR FL BR BL; corners UFR URB UBL ULF ...
    expect(on('EDGES')).toEqual([0, 1, 2, 3, 8, 11]);
    expect(on('CORNERS')).toEqual([0, 2]);
    expect(mask.orbits.CENTERS.pieces.every((p) => p.facelets[0] === 'regular')).toBe(true);
  });
});
