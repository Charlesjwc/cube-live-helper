import { describe, expect, it, vi } from 'vitest';
import {
  FACES,
  SOLVED,
  applyAlg,
  applyTurn,
  type CubeState,
  type Face,
  type FaceTurn,
} from './cube';
import { bestCross, crossDistance, crossDistanceCounts, crossText } from './cross';
import { seededRandom } from './f2l.fixture';
import { crossDone } from './stages';

const TURNS: readonly FaceTurn[] = FACES.flatMap((face) =>
  ([1, 2, 3] as const).map((amount) => ({ face, amount })),
);

const apply = (s: CubeState, turns: readonly FaceTurn[]) => turns.reduce(applyTurn, s);

function randomTurns(rnd: () => number, n: number): FaceTurn[] {
  return Array.from({ length: n }, () => TURNS[Math.floor(rnd() * TURNS.length)]);
}

/** Plain search on full cube states, shortest first, with no table. */
function bruteDistance(s: CubeState): number {
  const search = (state: CubeState, left: number, lastFace: Face | null): boolean => {
    if (left === 0) return crossDone(state);
    for (const t of TURNS) {
      if (t.face === lastFace) continue;
      if (search(applyTurn(state, t), left - 1, t.face)) return true;
    }
    return false;
  };
  for (let depth = 0; ; depth++) if (search(s, depth, null)) return depth;
}

/** Every shortest cross, found by stepping down the distances. */
function allShortest(s: CubeState, lastFace: Face | null = null): FaceTurn[][] {
  const d = crossDistance(s);
  if (d === 0) return [[]];
  const out: FaceTurn[][] = [];
  for (const t of TURNS) {
    if (t.face === lastFace) continue;
    const next = applyTurn(s, t);
    if (crossDistance(next) !== d - 1) continue;
    for (const rest of allShortest(next, t.face)) out.push([t, ...rest]);
  }
  return out;
}

const scrambles = (() => {
  const rnd = seededRandom(2026);
  return Array.from({ length: 1000 }, () => randomTurns(rnd, 25));
})();

describe('the distance table', () => {
  it('matches the published cross statistics', () => {
    const counts = crossDistanceCounts();
    expect(counts).toEqual([1, 15, 158, 1394, 9809, 46381, 97254, 34966, 102]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(190080);
  });

  it('agrees with a brute-force search', { timeout: 30_000 }, () => {
    const rnd = seededRandom(5);
    const positions: CubeState[] = [];
    for (let i = 0; i < 100; i++) positions.push(apply(SOLVED, randomTurns(rnd, 1 + (i % 4))));
    for (let i = 0; i < 10; i++) positions.push(apply(SOLVED, randomTurns(rnd, 5)));
    for (const s of positions) expect(crossDistance(s)).toBe(bruteDistance(s));
  });

  it('agrees with crossDone', () => {
    expect(crossDistance(SOLVED)).toBe(0);
    for (const sc of scrambles.slice(0, 200)) {
      const s = apply(SOLVED, sc);
      expect(crossDistance(s) === 0).toBe(crossDone(s));
    }
    // The cross done but the rest scrambled.
    expect(crossDistance(applyAlg(SOLVED, "R' D R D2 F D' F'"))).toBe(0);
  });

  it('is the same for the scramble turned about the white axis and mirrored', () => {
    const turnAbout: Record<Face, Face> = { U: 'U', D: 'D', F: 'R', R: 'B', B: 'L', L: 'F' };
    const mirror: Record<Face, Face> = { U: 'U', D: 'D', F: 'F', B: 'B', R: 'L', L: 'R' };
    for (const sc of scrambles) {
      const d = crossDistance(apply(SOLVED, sc));
      let rotated = sc;
      for (let k = 1; k <= 3; k++) {
        rotated = rotated.map((t) => ({ face: turnAbout[t.face], amount: t.amount }));
        expect(crossDistance(apply(SOLVED, rotated))).toBe(d);
      }
      const mirrored = sc.map((t) => ({
        face: mirror[t.face],
        amount: (4 - t.amount) as 1 | 2 | 3,
      }));
      expect(crossDistance(apply(SOLVED, mirrored))).toBe(d);
    }
  });
});

describe('bestCross', () => {
  it('solves the cross in the shortest number of turns', () => {
    for (const sc of scrambles) {
      const s = apply(SOLVED, sc);
      const cross = bestCross(s);
      expect(cross.length).toBe(crossDistance(s));
      expect(crossDone(apply(s, cross))).toBe(true);
      for (let i = 1; i < cross.length; i++) expect(cross[i].face).not.toBe(cross[i - 1].face);
    }
  });

  it('is [] for a solved cross', () => {
    expect(bestCross(SOLVED)).toEqual([]);
    expect(bestCross(applyAlg(SOLVED, "R' D R D2 F D' F'"))).toEqual([]);
  });

  it('picks one without B over one with B', () => {
    const s = applyAlg(SOLVED, "U2 B' U2");
    expect(allShortest(s).map(crossText)).toContain('D2 B D2');
    expect(crossText(bestCross(s))).toBe("L2 F' L2");
  });

  it('picks one without F over one with F', () => {
    const s = applyAlg(SOLVED, 'U L2 U2');
    const all = allShortest(s).map(crossText);
    expect(all).toContain('D U F2');
    expect(all).toContain("D2 R2 D'");
    expect(crossText(bestCross(s))).toBe('U2 L2 D');
  });

  it('picks the first in the fixed order between equally good crosses', () => {
    // R before L.
    const s1 = applyAlg(SOLVED, "R2 L'");
    expect(allShortest(s1).map(crossText).sort()).toEqual(['L2 R', 'R L2']);
    expect(crossText(bestCross(s1))).toBe('R L2');
    // R2 before L (R before L comes first, turn by turn).
    const s2 = applyAlg(SOLVED, "R' D L2");
    expect(allShortest(s2).map(crossText).sort()).toEqual(['L R2', 'R2 L']);
    expect(crossText(bestCross(s2))).toBe('R2 L');
  });

  it('always gives the pick by the three rules', () => {
    const order = ['R', 'L', 'U', 'D', 'F', 'B'];
    const amount = (text: string) => (text.length === 1 ? 0 : text[1] === "'" ? 1 : 2);
    const key = (text: string) => {
      const words = text.split(' ');
      return [
        words.filter((w) => w[0] === 'B').length,
        words.filter((w) => w[0] === 'F').length,
        ...words.map((w) => order.indexOf(w[0]) * 3 + amount(w)),
      ];
    };
    const less = (a: number[], b: number[]) => {
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
      return false;
    };
    for (const sc of scrambles.slice(0, 100)) {
      const s = apply(SOLVED, sc);
      const all = allShortest(s).map(crossText);
      const expected = all.reduce((best, x) => (less(key(x), key(best)) ? x : best));
      expect(crossText(bestCross(s))).toBe(expected);
    }
  });
});

describe('crossText', () => {
  it('writes our turns in the solving hold (white down, green front)', () => {
    const turns = ['U', 'R', "F'", 'B2'].map((t) => applyAlgTurn(t));
    expect(crossText(turns)).toBe("D L F' B2");
  });
});

function applyAlgTurn(text: string): FaceTurn {
  const amount = text.length === 1 ? 1 : text[1] === '2' ? 2 : 3;
  return { face: text[0] as Face, amount };
}

describe('speed', () => {
  it('builds the table in under 2 seconds', async () => {
    vi.resetModules();
    const fresh = await import('./cross');
    const start = performance.now();
    fresh.warmCrossTable();
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('finds the best cross in under 10 ms on average', () => {
    const positions = scrambles.slice(0, 200).map((sc) => apply(SOLVED, sc));
    crossDistance(SOLVED);
    const start = performance.now();
    for (const s of positions) bestCross(s);
    expect((performance.now() - start) / positions.length).toBeLessThan(10);
  });
});
