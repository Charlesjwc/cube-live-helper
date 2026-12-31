import { describe, expect, it } from 'vitest';
import { cube3x3x3 } from 'cubing/puzzles';
import { SOLVED, applyAlg } from '../../core/cube';
import { toKPattern } from './toKPattern';

// cubing.js has its own, independent cube model. If our move tables or the conversion had a
// mistake, the two would disagree here.
const ALGS = [
  'U',
  'R',
  'F',
  'D',
  'L',
  'B',
  "R U R' U'",
  "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  "B2 D' L F2 U R' D2 B L' U2 F R2 D' B' L2 U' F' R D B2",
];

describe('conversion to cubing.js', () => {
  it.each(ALGS)('agrees with cubing.js after %s', async (alg) => {
    const kpuzzle = await cube3x3x3.kpuzzle();
    const ours = toKPattern(kpuzzle, applyAlg(SOLVED, alg));
    const theirs = kpuzzle.defaultPattern().applyAlg(alg);
    expect(ours.isIdentical(theirs)).toBe(true);
  });
});
