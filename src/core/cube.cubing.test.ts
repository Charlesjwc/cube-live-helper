import { describe, expect, it } from 'vitest';
import type { KPattern } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import { SOLVED, applyAlg, scrambledState, toFacelets } from './cube';
import { toKPattern } from './cubing.fixture';
import { seededRandom } from './f2l.fixture';

// cubing.js has its own, independent cube model. If our move tables had a mistake, the two would
// disagree here. cubing.js is only imported in this test file: core code itself imports nothing.

// cubing.js's pieces in its own order, each named by its stickers.
const EDGES = 'UF UR UB UL DF DR DB DL FR FL BR BL'.split(' ');
const CORNERS = 'UFR URB UBL ULF DRF DFL DLB DBR'.split(' ');
/** The unfolded cube: each side, and the sides next to its first and last row and column. */
const NET = ['U BF LR', 'R UD FB', 'F UD LR', 'D FB LR', 'L UD BF', 'B UD RL'];

/** The 54 stickers of a cubing.js state, side by side, worked out without our own tables. */
function stickersOf({ patternData }: KPattern): string {
  const stickerAt = (sides: string) => {
    if (sides.length === 1) return sides;
    const [names, orbit] =
      sides.length === 3 ? [CORNERS, patternData.CORNERS] : [EDGES, patternData.EDGES];
    const slot = names.findIndex((name) => [...sides].every((side) => name.includes(side)));
    const place = names[slot].indexOf(sides[0]);
    // The names go around the corner the other way than a twist does.
    const twist = orbit.orientation[slot];
    return names[orbit.pieces[slot]][(place + twist) % sides.length];
  };
  return NET.map((text) => {
    const [side, rows, columns] = text.split(' ');
    return Array.from({ length: 9 }, (_, i) =>
      stickerAt(
        side + ([rows[0], '', rows[1]][Math.floor(i / 3)] + [columns[0], '', columns[1]][i % 3]),
      ),
    ).join('');
  }).join('');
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

  it('has the same stickers as cubing.js after a scramble', async () => {
    const kpuzzle = await cube3x3x3.kpuzzle();
    const random = seededRandom(7);
    const pick = (from: string[]) => from[Math.floor(random() * from.length)];
    for (let i = 0; i < 20; i++) {
      const turns = Array.from({ length: 20 }, () => pick([...'URFDLB']) + pick(['', '2', "'"]));
      const scramble = turns.join(' ');
      const theirs = kpuzzle.defaultPattern().applyAlg(scramble);
      expect(toFacelets(scrambledState(scramble)), scramble).toBe(stickersOf(theirs));
    }
  });
});
