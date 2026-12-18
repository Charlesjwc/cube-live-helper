import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, FACES } from './cube';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from './knownSolve.fixture';
import { stagesDone, turnsFromSolved } from './stages';

describe('stagesDone', () => {
  it('counts 0, 1, 2, 3, 4 through a known solve', () => {
    let s = applyAlg(SOLVED, SCRAMBLE);
    expect(stagesDone(s)).toBe(0);
    const seen = [CROSS, F2L, OLL, PLL].map((part) => {
      s = applyAlg(s, part);
      return stagesDone(s);
    });
    expect(seen).toEqual([1, 2, 3, 4]);
  });

  it('is 4 on a solved cube', () => {
    expect(stagesDone(SOLVED)).toBe(4);
  });

  it('is 0 when a white edge is moved out of the cross', () => {
    expect(stagesDone(applyAlg(SOLVED, 'F'))).toBe(0);
  });

  it('is 3 when only the top layer is turned (OLL done, PLL not)', () => {
    expect(stagesDone(applyAlg(SOLVED, 'D'))).toBe(3);
  });
});

describe('turnsFromSolved', () => {
  it('is 0 when solved', () => {
    expect(turnsFromSolved(SOLVED)).toBe(0);
  });

  it('is 1 after each of the 18 single turns', () => {
    for (const face of FACES) {
      for (const amount of [1, 2, 3] as const) {
        expect(turnsFromSolved(applyTurn(SOLVED, { face, amount }))).toBe(1);
      }
    }
  });

  it("is 'more' after R U", () => {
    expect(turnsFromSolved(applyAlg(SOLVED, 'R U'))).toBe('more');
  });
});
