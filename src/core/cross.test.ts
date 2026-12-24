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
import {
  bestCross,
  crossDistance,
  crossDistanceCounts,
  crossText,
  reviewCross,
  startCross,
  trackCrossTurn,
  type CrossHelper,
} from './cross';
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

describe('the cross helper', () => {
  const planOf = (h: CrossHelper) => (h.kind === 'cross' ? h.plan : null);
  const positions = scrambles.slice(0, 200).map((sc) => apply(SOLVED, sc));

  it('startCross gives none without a cube or with the cross done, else bestCross', () => {
    expect(startCross(null)).toEqual({ kind: 'none' });
    expect(startCross(SOLVED)).toEqual({ kind: 'none' });
    expect(startCross(applyAlg(SOLVED, "R' D R D2 F D' F'"))).toEqual({ kind: 'none' });
    const s = positions[0];
    expect(startCross(s)).toEqual({ kind: 'cross', plan: bestCross(s) });
  });

  it('keeps the rest of the plan while you follow it, then gives none', () => {
    for (const start of positions.slice(0, 50)) {
      let s = start;
      let h = startCross(s);
      const plan = planOf(h)!;
      for (let i = 0; i < plan.length; i++) {
        s = applyTurn(s, plan[i]);
        h = trackCrossTurn(h, plan[i], s);
        if (i < plan.length - 1) expect(planOf(h)).toEqual(plan.slice(i + 1));
      }
      expect(h).toEqual({ kind: 'none' });
    }
  });

  it('keeps what is left of a half turn done as two quarter turns', () => {
    // A position whose plan starts with a half turn, where either quarter of it keeps the
    // leftover quarter on a shortest cross.
    const start = positions.find((s) => {
      const [first] = bestCross(s);
      return (
        first.amount === 2 &&
        [1, 3].every(
          (amount) =>
            crossDistance(applyTurn(s, { face: first.face, amount: amount as 1 | 3 })) ===
            crossDistance(s),
        )
      );
    })!;
    const plan = bestCross(start);
    const face = plan[0].face;
    for (const amount of [1, 3] as const) {
      const turn = { face, amount };
      const s1 = applyTurn(start, turn);
      const h1 = trackCrossTurn(startCross(start), turn, s1);
      expect(planOf(h1)).toEqual([turn, ...plan.slice(1)]);
      const s2 = applyTurn(s1, turn);
      const h2 = trackCrossTurn(h1, turn, s2);
      expect(planOf(h2)).toEqual(plan.length > 1 ? plan.slice(1) : null);
    }
  });

  it('picks a new shortest cross after a turn not in the plan', () => {
    for (const start of positions.slice(0, 50)) {
      const plan = bestCross(start);
      const turn = TURNS.find((t) => t.face !== plan[0].face)!;
      const s = applyTurn(start, turn);
      const h = trackCrossTurn(startCross(start), turn, s);
      if (crossDone(s)) expect(h).toEqual({ kind: 'none' });
      else {
        expect(planOf(h)).toEqual(bestCross(s));
        expect(planOf(h)!.length).toBe(crossDistance(s));
      }
    }
  });

  it('picks a new cross when the leftover of the first face is no longer shortest', () => {
    // For example R' when the plan starts with R: the leftover R2 is not on a shortest cross.
    let checked = 0;
    for (const start of positions) {
      const plan = bestCross(start);
      if (plan[0].amount !== 1) continue;
      const turn = { face: plan[0].face, amount: 3 as const };
      const s = applyTurn(start, turn);
      if (crossDistance(s) === plan.length) continue; // the leftover is still shortest here
      checked++;
      expect(planOf(trackCrossTurn(startCross(start), turn, s))).toEqual(bestCross(s));
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('reviewCross', () => {
  const positions = scrambles.slice(0, 100).map((sc) => apply(SOLVED, sc));

  it('a solve that does the shortest cross: yours is the shortest', () => {
    for (const start of positions.slice(0, 20)) {
      const plan = bestCross(start);
      const review = reviewCross(start, [...plan, ...randomTurns(seededRandom(1), 10)]);
      expect(review).toEqual({ shortest: plan, yours: plan, crossTurn: plan.length - 1 });
    }
  });

  it('simplifies a half turn done as two quarter turns and turns that cancel out', () => {
    const start = positions.find((s) => bestCross(s).some((t) => t.amount === 2))!;
    const plan = bestCross(start);
    const half = plan.findIndex((t) => t.amount === 2);
    const quarter: FaceTurn = { face: plan[half].face, amount: 1 };
    const other: Face = plan[0].face === 'R' || plan[0].face === 'L' ? 'F' : 'R';
    const turns: FaceTurn[] = [
      { face: other, amount: 1 },
      { face: other, amount: 3 },
      ...plan.slice(0, half),
      quarter,
      quarter,
      ...plan.slice(half + 1),
    ];
    const review = reviewCross(start, turns)!;
    expect(review.yours).toEqual(plan);
    expect(review.crossTurn).toBe(turns.length - 1);
    expect(review.shortest).toEqual(plan);
  });

  it('keeps the first time the cross was done when it is broken again later', () => {
    const start = positions[0];
    const plan = bestCross(start);
    const turns: FaceTurn[] = [...plan, { face: 'R', amount: 1 }, { face: 'R', amount: 3 }];
    expect(crossDone(apply(start, turns))).toBe(true);
    expect(reviewCross(start, turns)!.crossTurn).toBe(plan.length - 1);
  });

  it('is null when the cross was done at the start or never done', () => {
    expect(reviewCross(SOLVED, [{ face: 'R', amount: 1 }])).toBeNull();
    expect(reviewCross(positions[0], [])).toBeNull();
    expect(reviewCross(positions[0], [{ face: 'D', amount: 1 }])).toBeNull();
  });
});
