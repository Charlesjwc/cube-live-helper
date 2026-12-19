import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, sameState, type CubeState, type FaceTurn } from './cube';
import * as known from './knownSolve.fixture';
import { f2lDone, ollDone } from './stages';
import {
  ALGORITHMS,
  F2L_CASES,
  F2L_GROUP_LABELS,
  algorithmFor,
  caseState,
  type Algorithm,
} from './algorithms';
import { LL_FRAMES, parseAlg } from './moves';

const turnsOf = (alg: Algorithm, frame = LL_FRAMES[0]) =>
  parseAlg(alg.alg, frame).steps.flatMap((s) => s.turns);

const D = (amount: number): FaceTurn[] =>
  amount === 0 ? [] : [{ face: 'D', amount: amount as 1 | 2 | 3 }];

/** A text key for a cube state, to put states in sets. */
const key = (s: CubeState) => [s.cp, s.co, s.ep, s.eo].map((x) => x.join(',')).join('|');

/** The case with the top turned first: D^before, then the case's pieces. */
function conjugate(s: CubeState, before: number): CubeState {
  const top = D(before).reduce(applyTurn, SOLVED);
  return {
    cp: s.cp.map((from) => top.cp[from]),
    co: s.cp.map((from, i) => (top.co[from] + s.co[i]) % 3),
    ep: s.ep.map((from) => top.ep[from]),
    eo: s.ep.map((from, i) => (top.eo[from] + s.eo[i]) % 2),
  };
}

const byStep = (step: Algorithm['step']) => ALGORITHMS.filter((a) => a.step === step);

describe('the algorithm table', () => {
  it('has 3 OLL edge, 7 OLL corner and 21 PLL algorithms', () => {
    expect(ALGORITHMS).toHaveLength(31);
    expect(byStep('oll-edges').map((a) => a.name)).toEqual(['Line', 'L', 'Dot']);
    expect(byStep('oll-corners').map((a) => a.name)).toEqual([
      'Sune',
      'Antisune',
      'H',
      'Pi',
      'U',
      'T',
      'L',
    ]);
    expect(byStep('pll').map((a) => a.name)).toEqual([
      'Ua',
      'Ub',
      'H',
      'Z',
      'Aa',
      'Ab',
      'E',
      'T',
      'F',
      'Ja',
      'Jb',
      'Ra',
      'Rb',
      'Ga',
      'Gb',
      'Gc',
      'Gd',
      'Na',
      'Nb',
      'V',
      'Y',
    ]);
  });

  it('has unique names within each step', () => {
    for (const step of ['oll-edges', 'oll-corners', 'pll'] as const) {
      const names = byStep(step).map((a) => a.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('labels the two OLL corner cases that have nicknames', () => {
    expect(algorithmFor('oll-corners', 'U').label).toBe('U (headlights)');
    expect(algorithmFor('oll-corners', 'L').label).toBe('L (bowtie)');
    for (const a of ALGORITHMS) {
      if (!(a.step === 'oll-corners' && (a.name === 'U' || a.name === 'L'))) {
        expect(a.label).toBe(a.name);
      }
    }
  });

  it('every algorithm can be read', () => {
    for (const a of ALGORITHMS) expect(() => parseAlg(a.alg, LL_FRAMES[0])).not.toThrow();
  });
});

describe('algorithmFor', () => {
  it('finds an algorithm by step and name', () => {
    expect(algorithmFor('pll', 'T').alg).toBe("R U R' U' R' F R2 U' R' U' R U R' F'");
    expect(algorithmFor('oll-corners', 'Sune').alg).toBe("R U R' U R U2 R'");
    expect(algorithmFor('oll-edges', 'L').alg).toBe("f R U R' U' f'");
  });

  it('tells apart cases with the same name in different steps', () => {
    expect(algorithmFor('pll', 'H').alg).not.toBe(algorithmFor('oll-corners', 'H').alg);
    expect(algorithmFor('oll-edges', 'L').alg).not.toBe(algorithmFor('oll-corners', 'L').alg);
  });

  it('throws for a case that does not exist', () => {
    expect(() => algorithmFor('pll', 'Q')).toThrow();
    expect(() => algorithmFor('oll-edges', 'Sune')).toThrow();
  });
});

describe.each(ALGORITHMS.map((a) => [`${a.step} ${a.name}`, a] as const))('%s', (_, alg) => {
  it.each(LL_FRAMES.map((f, i) => [i, f] as const))('in frame %i', (_i, frame) => {
    const { endFrame } = parseAlg(alg.alg, frame);
    expect(endFrame).toEqual(frame);
    const start = caseState(alg, frame);
    expect(f2lDone(start)).toBe(true);
    expect(sameState(start, SOLVED)).toBe(false);
    const end = turnsOf(alg, frame).reduce(applyTurn, start);
    expect(sameState(end, SOLVED)).toBe(true);
  });

  it('is the right kind of case', () => {
    const s = caseState(alg);
    if (alg.step === 'pll') {
      expect(ollDone(s)).toBe(true);
    } else if (alg.step === 'oll-corners') {
      expect(ollDone(s)).toBe(false);
      // Corner cases have the yellow cross done: every top edge faces up.
      expect(s.eo.slice(4, 8)).toEqual([0, 0, 0, 0]);
    } else {
      // Edge cases come before the yellow cross: some top edge is flipped.
      expect(s.eo.slice(4, 8).some((x) => x === 1)).toBe(true);
    }
  });
});

describe('the cases are all different', () => {
  it('no two PLL cases are the same, whatever the U turns before and after', () => {
    const seen = new Map<string, string>();
    for (const a of byStep('pll')) {
      const mine = new Set<string>();
      for (let before = 0; before < 4; before++) {
        for (let after = 0; after < 4; after++) {
          mine.add(key(D(after).reduce(applyTurn, conjugate(caseState(a), before))));
        }
      }
      for (const k of mine) {
        expect(seen.get(k) ?? a.name).toBe(a.name);
        seen.set(k, a.name);
      }
    }
    expect(new Set(seen.values()).size).toBe(21);
  });

  it('no two OLL corner cases have the same yellow pattern under any U turn', () => {
    const pattern = (s: CubeState) => s.co.slice(4, 8).join('');
    const seen = new Map<string, string>();
    for (const a of byStep('oll-corners')) {
      const mine = new Set<string>();
      for (let k = 0; k < 4; k++) mine.add(pattern(D(k).reduce(applyTurn, caseState(a))));
      for (const p of mine) {
        expect(seen.get(p) ?? a.name).toBe(a.name);
        seen.set(p, a.name);
      }
    }
    expect(new Set(seen.values()).size).toBe(7);
  });

  it('no two OLL edge cases have the same edge pattern under any U turn', () => {
    const pattern = (s: CubeState) => s.eo.slice(4, 8).join('');
    const seen = new Map<string, string>();
    for (const a of byStep('oll-edges')) {
      for (let k = 0; k < 4; k++) {
        const p = pattern(D(k).reduce(applyTurn, caseState(a)));
        expect(seen.get(p) ?? a.name).toBe(a.name);
        seen.set(p, a.name);
      }
    }
    expect(new Set(seen.values()).size).toBe(3);
  });
});

describe('caseState', () => {
  it('uses the green frame by default', () => {
    for (const a of ALGORITHMS) {
      expect(sameState(caseState(a), caseState(a, LL_FRAMES[0]))).toBe(true);
    }
  });

  it('gives the same case turned when held another way', () => {
    // The same algorithm held with a different front is the same case seen from another side:
    // some U turn before and after maps one to the other.
    for (const a of ALGORITHMS) {
      const green = caseState(a);
      for (const frame of LL_FRAMES.slice(1)) {
        const other = caseState(a, frame);
        let found = false;
        for (let k = 0; k < 4 && !found; k++) {
          found = sameState(D((4 - k) % 4).reduce(applyTurn, conjugate(green, k)), other);
        }
        expect(found).toBe(true);
      }
    }
  });

  it("is the position the known solve's T perm solves", () => {
    // knownSolve.fixture's PLL is the T perm held with green in front, in our notation.
    const t = algorithmFor('pll', 'T');
    const solvedByKnown = applyAlg(caseState(t), known.PLL);
    expect(sameState(solvedByKnown, SOLVED)).toBe(true);
  });
});

describe('the F2L algorithms', () => {
  it('has 41 cases numbered 1 to 41', () => {
    expect(F2L_CASES).toHaveLength(41);
    F2L_CASES.forEach((c, i) => expect(c.number).toBe(i + 1));
  });

  it('has groups of 4, 12, 8, 6, 6 and 5 cases, in order', () => {
    const sizes = Object.keys(F2L_GROUP_LABELS).map(
      (g) => F2L_CASES.filter((c) => c.group === g).length,
    );
    expect(sizes).toEqual([4, 12, 8, 6, 6, 5]);
    const order = F2L_CASES.map((c) => Object.keys(F2L_GROUP_LABELS).indexOf(c.group));
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it('labels the groups', () => {
    expect(F2L_GROUP_LABELS['white-up']).toBe('Corner on top, white facing up');
    expect(F2L_GROUP_LABELS['both-in-slot']).toBe('Both in the slot, turned wrong');
  });

  it('reads every algorithm with parseAlg in every yellow-up hold', () => {
    for (const c of F2L_CASES) {
      for (const frame of LL_FRAMES) expect(() => parseAlg(c.alg, frame)).not.toThrow();
    }
  });

  it('keeps the agreed algorithms for a few cases', () => {
    expect(F2L_CASES[1].alg).toBe("F' U' F");
    expect(F2L_CASES[8].alg).toBe("d R' U2 R d' R U R'");
    expect(F2L_CASES[23].alg).toBe("y' R' U' R U2 R' U' R U R' U' R"); // Charles: no F moves
    expect(F2L_CASES[40].alg).toBe("R U' R' d R' U2 R U R' U2 R");
  });
});
