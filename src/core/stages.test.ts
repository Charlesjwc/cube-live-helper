import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, FACES } from './cube';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from './knownSolve.fixture';
import { algorithmFor, caseState } from './algorithms';
import { pairFrame } from './f2l';
import { applyTurns, turnsOf } from './f2l.fixture';
import { crossDone, ollEdgesDone, pairsDone, stagesDone, turnsFromSolved } from './stages';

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

describe('pairsDone', () => {
  it('counts 4 to 0 pairs as they are taken out one by one', () => {
    let s = SOLVED;
    expect(pairsDone(s)).toBe(4);
    [3, 2, 1, 0].forEach((pair, i) => {
      s = applyTurns(s, turnsOf("R U R'", pairFrame(pair)));
      expect(crossDone(s)).toBe(true);
      expect(pairsDone(s)).toBe(3 - i);
    });
  });

  it('is 0 with pairs home but the cross broken', () => {
    // Our F moves only two of the four pairs.
    expect(pairsDone(applyAlg(SOLVED, 'F'))).toBe(0);
  });
});

describe('ollEdgesDone', () => {
  it('is false for Dot, L and Line', () => {
    for (const name of ['Dot', 'L', 'Line']) {
      expect(ollEdgesDone(caseState(algorithmFor('oll-edges', name))), name).toBe(false);
    }
  });

  it('is true for a corners case, and later', () => {
    expect(ollEdgesDone(caseState(algorithmFor('oll-corners', 'Sune')))).toBe(true);
    expect(ollEdgesDone(caseState(algorithmFor('pll', 'T')))).toBe(true);
    expect(ollEdgesDone(SOLVED)).toBe(true);
  });

  it('is false with F2L broken, though the yellow edges are turned right', () => {
    const s = applyAlg(SOLVED, "L D L'");
    expect(s.eo.slice(4, 8)).toEqual([0, 0, 0, 0]);
    expect(ollEdgesDone(s)).toBe(false);
  });
});
