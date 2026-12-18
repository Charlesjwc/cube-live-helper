import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, type CubeState, type Face, type FaceTurn } from './cube';
import { ALGORITHMS, algorithmFor, caseState, type Algorithm } from './algorithms';
import { LL_FRAMES, parseAlg } from './moves';
import { f2lDone } from './stages';
import {
  finalAuf,
  holdAdvice,
  lastLayerSides,
  lastLayerTop,
  preAuf,
  recognize,
  type Recognition,
} from './cases';

const FRONTS: readonly Face[] = ['F', 'L', 'B', 'R'];
const YELLOW: Face = 'D';

/** `k` of your U turns (our D). */
const u = (s: CubeState, k: number): CubeState =>
  k % 4 === 0 ? s : applyTurn(s, { face: 'D', amount: (k % 4) as 1 | 2 | 3 });

const turnsOf = (a: Algorithm, frame = LL_FRAMES[0]): FaceTurn[] =>
  parseAlg(a.alg, frame).steps.flatMap((s) => s.turns);

const nameOf = (r: Recognition | null) => (r && 'name' in r ? `${r.step} ${r.name}` : r?.step);

// ---- all 62,208 last-layer positions ---------------------------------------------------------

function permutations(xs: number[]): number[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) =>
    permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
  );
}

function parity(p: number[]): number {
  let n = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) n++;
  return n % 2;
}

function allLastLayers(): CubeState[] {
  const perms = permutations([4, 5, 6, 7]);
  const twists: number[][] = [];
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 3; c++) twists.push([a, b, c, (6 - a - b - c) % 3]);
  const flips: number[][] = [];
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) flips.push([a, b, c, (a + b + c) % 2]);
  const out: CubeState[] = [];
  for (const cp of perms) {
    for (const ep of perms) {
      if (parity(cp) !== parity(ep)) continue;
      for (const co of twists) {
        for (const eo of flips) {
          out.push({
            cp: [0, 1, 2, 3, ...cp],
            co: [0, 0, 0, 0, ...co],
            ep: [0, 1, 2, 3, ...ep, 8, 9, 10, 11],
            eo: [0, 0, 0, 0, ...eo, 0, 0, 0, 0],
          });
        }
      }
    }
  }
  return out;
}

const ALL = allLastLayers();

const EXPECTED_COUNTS: Record<string, number> = {
  'oll-edges Dot': 7776,
  'oll-edges Line': 15552,
  'oll-edges L': 31104,
  'oll-corners H': 576,
  'oll-corners Pi': 1152,
  'oll-corners Sune': 1152,
  'oll-corners Antisune': 1152,
  'oll-corners U': 1152,
  'oll-corners T': 1152,
  'oll-corners L': 1152,
  'pll Na': 4,
  'pll Nb': 4,
  'pll H': 4,
  'pll E': 8,
  'pll Z': 8,
  ...Object.fromEntries(
    [
      'Ua',
      'Ub',
      'Aa',
      'Ab',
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
      'V',
      'Y',
    ].map((n) => [`pll ${n}`, 16]),
  ),
  solved: 1,
  aligned: 3,
};

describe('every last-layer position', () => {
  it('builds all 62,208 positions, each with F2L done and all different', () => {
    expect(ALL).toHaveLength(62208);
    expect(ALL.every(f2lDone)).toBe(true);
    const keys = new Set(ALL.map((s) => [s.cp, s.co, s.ep, s.eo].join('|')));
    expect(keys.size).toBe(62208);
  });

  it('names every position with the expected count per case', () => {
    const counts: Record<string, number> = {};
    for (const s of ALL) {
      const r = recognize(s);
      expect(r).not.toBeNull();
      if (r && 'name' in r) expect(r.name).not.toBe('?');
      const k = nameOf(r)!;
      counts[k] = (counts[k] ?? 0) + 1;
    }
    expect(counts).toEqual(EXPECTED_COUNTS);
  });

  it('preAuf with the named algorithm is never null, for every position and holding', () => {
    let failures = 0;
    for (const s of ALL) {
      const r = recognize(s);
      if (!r || !('name' in r)) continue;
      const a = algorithmFor(r.step, r.name);
      for (const frame of LL_FRAMES) if (preAuf(s, a, frame) === null) failures++;
    }
    expect(failures).toBe(0);
  }, 600_000);
});

describe('every algorithm in every holding', () => {
  it.each(ALGORITHMS.map((a) => [`${a.step} ${a.name}`, a] as const))(
    'recognizes the case %s solves',
    (_, a) => {
      for (const frame of LL_FRAMES) {
        const base = caseState(a, frame);
        for (let before = 0; before < 4; before++) {
          const afters = a.step === 'pll' ? [0, 1, 2, 3] : [0];
          for (const after of afters) {
            // Your U turn before the case means undoing it after the algorithm: the case is
            // the solved-by-alg position turned by U on either side.
            let s = u(SOLVED, after);
            s = [...turnsOf(a, frame)]
              .reverse()
              .reduce(
                (st, t) => applyTurn(st, { face: t.face, amount: (4 - t.amount) as 1 | 2 | 3 }),
                s,
              );
            s = u(s, before);
            const r = recognize(s);
            expect(nameOf(r)).toBe(`${a.step} ${a.name}`);
            // And the same case without the extra turns is base.
            if (before === 0 && after === 0) expect(s).toEqual(base);
          }
        }
      }
    },
  );
});

describe('lastLayerSides and lastLayerTop', () => {
  it('reads the solved cube from green front', () => {
    expect(lastLayerSides(SOLVED, 'F')).toEqual([
      ['F', 'F', 'F'],
      ['L', 'L', 'L'],
      ['B', 'B', 'B'],
      ['R', 'R', 'R'],
    ]);
    expect(lastLayerTop(SOLVED, 'F')).toEqual(Array(9).fill('D'));
  });

  it('lists the sides going right from each front', () => {
    expect(lastLayerSides(SOLVED, 'L').map((s) => s[0])).toEqual(['L', 'B', 'R', 'F']);
    expect(lastLayerSides(SOLVED, 'R').map((s) => s[0])).toEqual(['R', 'F', 'L', 'B']);
  });

  it('throws for a front that is not a side', () => {
    expect(() => lastLayerSides(SOLVED, 'U')).toThrow();
    expect(() => lastLayerTop(SOLVED, 'D')).toThrow();
  });

  it('turning the front is the same as turning the lists', () => {
    for (const a of ALGORITHMS) {
      const s = caseState(a);
      const green = lastLayerSides(s, 'F');
      FRONTS.forEach((front, k) => {
        expect(lastLayerSides(s, front)).toEqual([0, 1, 2, 3].map((i) => green[(i + k) % 4]));
      });
    }
  });

  /** The colors of each top piece from sides + top, for one front. */
  function pieces(s: CubeState, front: Face) {
    const [f, r, b, l] = lastLayerSides(s, front);
    const t = lastLayerTop(s, front);
    // Top picture: row 0 is the back (b is read from behind, so its left is your right).
    return {
      center: t[4],
      corners: [
        [t[6], l[2], f[0]], // front-left
        [t[8], f[2], r[0]], // front-right
        [t[2], r[2], b[0]], // back-right
        [t[0], b[2], l[0]], // back-left
      ],
      edges: [
        [t[7], f[1]],
        [t[5], r[1]],
        [t[1], b[1]],
        [t[3], l[1]],
      ],
    };
  }

  const REAL_CORNERS = ['DFL', 'DFR', 'DBR', 'DBL'].map((c) => [...c].sort().join(''));
  const REAL_EDGES = ['DF', 'DR', 'DB', 'DL'].map((e) => [...e].sort().join(''));

  it('sides and top agree on every case with every U turn, from every front', () => {
    for (const a of ALGORITHMS) {
      for (let k = 0; k < 4; k++) {
        const s = u(caseState(a), k);
        for (const front of FRONTS) {
          const p = pieces(s, front);
          expect(p.center).toBe(YELLOW);
          const cornerNames = p.corners.map((c) => {
            expect(c.filter((x) => x === YELLOW)).toHaveLength(1);
            return [...c].sort().join('');
          });
          expect(cornerNames.sort()).toEqual([...REAL_CORNERS].sort());
          const edgeNames = p.edges.map((e) => {
            expect(e.filter((x) => x === YELLOW)).toHaveLength(1);
            return [...e].sort().join('');
          });
          expect(edgeNames.sort()).toEqual([...REAL_EDGES].sort());
        }
      }
    }
  });

  it('the top picture is yellow exactly where the side sticker is not', () => {
    for (let i = 0; i < ALL.length; i += 97) {
      for (const front of FRONTS) {
        const p = pieces(ALL[i], front);
        for (const e of p.edges) expect(e[0] === YELLOW).toBe(e[1] !== YELLOW);
        for (const c of p.corners) expect(c[0] === YELLOW).toBe(c[1] !== YELLOW && c[2] !== YELLOW);
      }
    }
  });

  it('a corner and its pieces turn with the picture when you turn U', () => {
    // After your U, what was at the front-right is at the front-left... and the picture turns.
    const s = caseState(algorithmFor('oll-corners', 'Sune'));
    const before = lastLayerTop(s, 'F');
    const after = lastLayerTop(u(s, 1), 'F');
    // Your U turns the top clockwise seen from above: new[r][c] = old[2 - c][r].
    expect(after).toEqual(before.map((_, i) => before[(2 - (i % 3)) * 3 + Math.floor(i / 3)]));
  });
});

describe('recognize', () => {
  it('is null when F2L is not done', () => {
    expect(recognize(applyAlg(SOLVED, "R U R' U'"))).toBeNull();
    expect(recognize(applyAlg(SOLVED, "B2 D' L F2 U R' D2 B L' U2 F R2"))).toBeNull();
    expect(recognize(applyAlg(SOLVED, 'F'))).toBeNull();
  });

  it('says solved, and aligned after any U turn', () => {
    expect(recognize(SOLVED)).toEqual({ step: 'solved' });
    for (const k of [1, 2, 3]) expect(recognize(u(SOLVED, k))).toEqual({ step: 'aligned' });
  });

  it('gives the plain reason for a few cases', () => {
    expect(recognize(caseState(algorithmFor('oll-corners', 'Sune')))).toEqual({
      step: 'oll-corners',
      name: 'Sune',
      why: 'One yellow corner; the front-right yellow faces you: Sune',
    });
    expect(recognize(caseState(algorithmFor('pll', 'T')))).toEqual({
      step: 'pll',
      name: 'T',
      why: 'Headlights with opposite edge, blocks beside them: T',
    });
    expect(recognize(caseState(algorithmFor('oll-edges', 'Dot')))).toEqual({
      step: 'oll-edges',
      name: 'Dot',
      why: 'No yellow edges on top: Dot',
    });
  });

  it('every why ends with the case name', () => {
    for (const a of ALGORITHMS) {
      const r = recognize(caseState(a));
      expect(
        r &&
          'why' in r &&
          r.why.endsWith(a.name === 'L' && a.step === 'oll-corners' ? 'L (bowtie)' : a.name),
      ).toBe(true);
    }
  });

  it('recognizes the known v0.2 solve: Sune then T perm', () => {
    const afterF2l = applyAlg(
      SOLVED,
      // The inverse of OLL and PLL from knownSolve.fixture: the position before them.
      "F L D' L' D L D L2 F' L D L D' L' L D2 L' D' L D' L'",
    );
    expect(nameOf(recognize(afterF2l))).toBe('oll-corners Sune');
    const afterOll = applyAlg(afterF2l, "L D L' D L D2 L'");
    expect(nameOf(recognize(afterOll))).toBe('pll T');
    expect(recognize(applyAlg(afterOll, "L D L' D' L' F L2 D' L' D' L D L' F'"))).toEqual({
      step: 'solved',
    });
  });
});

describe('preAuf, holdAdvice and finalAuf', () => {
  it('preAuf is 0 for each case in the frame its algorithm was made in', () => {
    for (const a of ALGORITHMS) {
      for (const frame of LL_FRAMES) expect(preAuf(caseState(a, frame), a, frame)).toBe(0);
    }
  });

  it('preAuf finds the U turn that was added before the case', () => {
    for (const a of ALGORITHMS.filter((x) => x.step === 'oll-corners' && x.name !== 'H')) {
      const frame = LL_FRAMES[0];
      // Undo a U turn before the case: you need that U turn again first.
      for (const k of [1, 2, 3] as const) {
        const s = u(caseState(a, frame), 4 - k);
        const auf = preAuf(s, a, frame);
        expect(auf).not.toBeNull();
        expect(ollOk(applyTurnsAfter(s, auf!, a, frame))).toBe(true);
      }
    }
  });

  it('preAuf is null when the algorithm does not fit', () => {
    expect(preAuf(SOLVED, algorithmFor('oll-corners', 'Sune'), LL_FRAMES[0])).toBeNull();
    expect(
      preAuf(caseState(algorithmFor('pll', 'T')), algorithmFor('pll', 'Ua'), LL_FRAMES[0]),
    ).toBeNull();
  });

  it("prefers U, then U', then U2 when two fit", () => {
    // H OLL corners fits both with no turn and with U2; it says 0.
    const h = algorithmFor('oll-corners', 'H');
    expect(preAuf(caseState(h), h, LL_FRAMES[0])).toBe(0);
    expect(preAuf(u(caseState(h), 2), h, LL_FRAMES[0])).toBe(0);
    expect(preAuf(u(caseState(h), 1), h, LL_FRAMES[0])).toBe(1);
  });

  it('holdAdvice without a frame always says no U turn, and the frame fits', () => {
    for (let i = 0; i < ALL.length; i += 13) {
      const s = ALL[i];
      const r = recognize(s);
      if (!r || !('name' in r)) continue;
      const a = algorithmFor(r.step, r.name);
      const advice = holdAdvice(s, a, null);
      expect(advice.auf).toBe(0);
      expect(LL_FRAMES).toContainEqual(advice.frame);
      expect(preAuf(s, a, advice.frame)).toBe(0);
    }
  });

  it('holdAdvice with a frame keeps it and gives its preAuf', () => {
    for (let i = 0; i < ALL.length; i += 101) {
      const s = ALL[i];
      const r = recognize(s);
      if (!r || !('name' in r)) continue;
      const a = algorithmFor(r.step, r.name);
      for (const frame of LL_FRAMES) {
        const advice = holdAdvice(s, a, frame);
        expect(advice.frame).toBe(frame);
        expect(advice.auf).toBe(preAuf(s, a, frame));
      }
    }
  });

  it('holdAdvice throws when the algorithm cannot fit', () => {
    const sune = algorithmFor('oll-corners', 'Sune');
    expect(() => holdAdvice(SOLVED, sune, null)).toThrow();
    expect(() => holdAdvice(SOLVED, sune, LL_FRAMES[0])).toThrow();
  });

  it('finalAuf gives the U turn that solves an aligned cube', () => {
    expect(finalAuf(u(SOLVED, 1))).toBe(3);
    expect(finalAuf(u(SOLVED, 2))).toBe(2);
    expect(finalAuf(u(SOLVED, 3))).toBe(1);
  });

  it('finalAuf is null when not aligned', () => {
    expect(finalAuf(SOLVED)).toBeNull();
    expect(finalAuf(caseState(algorithmFor('pll', 'T')))).toBeNull();
    expect(finalAuf(applyAlg(SOLVED, 'R'))).toBeNull();
  });
});

function applyTurnsAfter(s: CubeState, auf: number, a: Algorithm, frame = LL_FRAMES[0]) {
  return turnsOf(a, frame).reduce(applyTurn, u(s, auf));
}
function ollOk(s: CubeState) {
  return s.co.slice(4, 8).every((x) => x === 0) && s.eo.slice(4, 8).every((x) => x === 0);
}
