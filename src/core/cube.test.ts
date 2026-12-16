import { describe, expect, it } from 'vitest';
import {
  SOLVED,
  applyAlg,
  fromFacelets,
  isSolved,
  parseFaceTurn,
  sameState,
  toFacelets,
} from './cube';

const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

describe('cube state', () => {
  it('starts solved', () => {
    expect(toFacelets(SOLVED)).toBe(SOLVED_FACELETS);
    expect(isSolved(SOLVED)).toBe(true);
  });

  it('matches the reference example for "F R" from gan-web-bluetooth', () => {
    const s = applyAlg(SOLVED, 'F R');
    expect(s.cp).toEqual([0, 5, 2, 1, 7, 4, 6, 3]);
    expect(s.co).toEqual([1, 2, 0, 2, 1, 1, 0, 2]);
    expect(s.ep).toEqual([1, 9, 2, 3, 11, 8, 6, 7, 4, 5, 10, 0]);
    expect(s.eo).toEqual([1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0]);
    expect(toFacelets(s)).toBe('UUFUUFLLFUUURRRRRRFFRFFDFFDRRBDDBDDBLLDLLDLLDLBBUBBUBB');
  });

  it('returns to solved after four quarter turns of any face', () => {
    for (const f of 'URFDLB') expect(isSolved(applyAlg(SOLVED, `${f} ${f} ${f} ${f}`))).toBe(true);
  });

  it('returns to solved after the sexy move six times', () => {
    expect(isSolved(applyAlg(SOLVED, "R U R' U' ".repeat(6)))).toBe(true);
  });

  it('undoes a turn with its inverse', () => {
    expect(isSolved(applyAlg(SOLVED, "R U2 F' D L2 B B' L2 D' F U2 R'"))).toBe(true);
  });

  it('reads stickers back into the same pieces', () => {
    const s = applyAlg(SOLVED, "R U F' L2 D B' R2 U' F D2 L B2");
    const back = fromFacelets(toFacelets(s));
    expect(back).not.toBeNull();
    expect(sameState(back!, s)).toBe(true);
  });

  it('rejects sticker strings that are not a cube', () => {
    expect(fromFacelets('U'.repeat(54))).toBeNull();
    expect(fromFacelets('short')).toBeNull();
  });

  it('parses turn notation', () => {
    expect(parseFaceTurn("R'")).toEqual({ face: 'R', amount: 3 });
    expect(parseFaceTurn('U2')).toEqual({ face: 'U', amount: 2 });
    expect(parseFaceTurn('x')).toBeNull();
  });
});
