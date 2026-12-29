import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, isSolved, type CubeState } from './cube';
import { F2L_CASES } from './algorithms';
import {
  F2L_TABLES,
  PAIR_NAMES,
  pairFrame,
  recognizePairs,
  suggestPair,
  takeOut,
  takeOutFor,
  type PairStatus,
} from './f2l';
import { D, applyTurns, casePosition, randomCrossDone, seededRandom, turnsOf } from './f2l.fixture';
import { COLOR_NAMES, LL_FRAMES } from './moves';
import { PAIRS, crossDone, f2lDone, pairHome } from './stages';
import { groupMoves } from './timing';

type CaseStatus = Extract<PairStatus, { kind: 'case' }>;

/** Apply a pair's shown U turns and then its shown algorithm. */
function solvePair(s: CubeState, p: CaseStatus): CubeState {
  return applyTurns(applyTurns(s, D(p.pre)), turnsOf(p.alg, p.frame));
}

function asCase(p: PairStatus): CaseStatus {
  if (p.kind !== 'case') throw new Error(`pair ${p.pair} is ${p.kind}`);
  return p;
}

describe('pairs and frames', () => {
  it('names the pairs by their colors', () => {
    expect(PAIR_NAMES).toEqual(['green-red', 'green-orange', 'blue-orange', 'blue-red']);
  });

  it('holds each pair with its slot at your front-right', () => {
    const fronts = [0, 1, 2, 3].map((p) => COLOR_NAMES[pairFrame(p).F]);
    expect(fronts).toEqual(['red', 'green', 'orange', 'blue']);
    for (let p = 0; p < 4; p++) {
      const f = pairFrame(p);
      // The slot between your front and right, next to white (our U), is this pair's corner.
      const names = [f.F, f.R].sort().join('');
      expect({ FR: 0, FL: 1, BL: 2, BR: 3 }[names]).toBe(p);
      expect(f.U).toBe('D');
    }
    expect(pairFrame(1)).toBe(LL_FRAMES[0]);
  });
});

describe('the lookup table', () => {
  it('has 149 keys per pair, every case, one key for cases 37 to 41 and four for the rest', () => {
    for (let p = 0; p < 4; p++) {
      const table = F2L_TABLES[p];
      expect(table.size).toBe(149);
      const counts = new Map<number, number>();
      for (const entry of table.values()) {
        counts.set(entry.f2lCase.number, (counts.get(entry.f2lCase.number) ?? 0) + 1);
      }
      for (const c of F2L_CASES) expect(counts.get(c.number)).toBe(c.number >= 37 ? 1 : 4);
    }
  });

  it('covers every position of the pair with its pieces on top or in its own slot', () => {
    for (let p = 0; p < 4; p++) {
      const [corner, edge] = PAIRS[p];
      let keys = 0;
      for (const cs of [4, 5, 6, 7, corner]) {
        for (const co of [0, 1, 2]) {
          for (const es of [4, 5, 6, 7, edge]) {
            for (const eo of [0, 1]) {
              if (cs === corner && co === 0 && es === edge && eo === 0) continue; // solved
              expect(F2L_TABLES[p].has(`${cs}:${co}:${es}:${eo}`)).toBe(true);
              keys++;
            }
          }
        }
      }
      expect(keys).toBe(149);
    }
  });
});

describe('every case, every pair, every U turn', () => {
  for (let p = 0; p < 4; p++) {
    it(`recognizes and solves all 41 cases for the ${PAIR_NAMES[p]} pair`, () => {
      for (const c of F2L_CASES) {
        for (let a = 0; a < 4; a++) {
          const s = casePosition(p, c.number, a);
          const pairs = recognizePairs(s)!;
          expect(pairs).toHaveLength(4);
          for (const other of pairs) {
            if (other.pair !== p) expect(other.kind).toBe('solved');
          }
          const mine = asCase(pairs[p]);
          expect(mine.f2lCase.number, `case ${c.number} a ${a}`).toBe(c.number);
          expect(mine.frame).toBe(pairFrame(p));
          // Cases 37 to 41 need no U turn, so with the top turned first only F2L ends done.
          const after = solvePair(s, mine);
          const done = c.number >= 37 && a !== 0 ? f2lDone(after) : isSolved(after);
          expect(done, `case ${c.number} a ${a}`).toBe(true);
          const path = [...D(mine.pre), ...turnsOf(mine.alg, mine.frame)];
          expect(mine.turns).toBe(groupMoves(path).length);
          // The folded algorithm never starts with a U turn when you also make U turns first.
          if (mine.pre !== 0) expect(c.alg.split(' ')[0]).not.toMatch(/^U/);
        }
      }
    });
  }
});

/** The pieces in the other pairs' slots, to check that an algorithm leaves them alone. */
function otherSlots(s: CubeState, pair: number) {
  return PAIRS.filter((_, q) => q !== pair).map(([c, e]) => [s.cp[c], s.co[c], s.ep[e], s.eo[e]]);
}

describe('a U turn right before a d', () => {
  it('counts as one move with it: case 11 with no U turn first is 7', () => {
    const [status] = [0, 1, 2, 3]
      .map((a) => asCase(recognizePairs(casePosition(0, 11, a))![0]))
      .filter((s) => s.pre === 0);
    expect(status.alg).toContain('U d');
    expect(status.turns).toBe(7);
  });

  it('decides the suggestion: case 11 before case 34 with U first', () => {
    // Before, both counted as 8 and the lower pair, case 34, was suggested.
    const random = seededRandom(5);
    let found = 0;
    for (let i = 0; i < 100_000 && found === 0; i++) {
      const pairs = recognizePairs(randomCrossDone(random))!;
      const cases = pairs.filter((p) => p.kind === 'case');
      if (cases.length !== 2) continue;
      const [first, second] = cases;
      if (first.f2lCase.number !== 34 || first.turns !== 8) continue;
      if (second.f2lCase.number !== 11 || second.pre !== 0) continue;
      found++;
      expect(suggestPair(pairs)).toBe(second.pair);
    }
    expect(found).toBe(1);
  });
});

describe('random positions with the cross done', () => {
  it('solves each case pair and leaves the cross and the other slots alone', () => {
    const random = seededRandom(4);
    let cases = 0;
    for (let i = 0; i < 500; i++) {
      const s = randomCrossDone(random);
      const pairs = recognizePairs(s)!;
      expect(pairs).not.toBeNull();
      for (const p of pairs) {
        expect(['solved', 'stuck', 'case']).toContain(p.kind);
        if (p.kind !== 'case') continue;
        cases++;
        const after = solvePair(s, p);
        expect(pairHome(after, p.pair)).toBe(true);
        expect(crossDone(after)).toBe(true);
        expect(otherSlots(after, p.pair)).toEqual(otherSlots(s, p.pair));
      }
    }
    expect(cases).toBeGreaterThan(500);
  });
});

describe('stuck pieces', () => {
  // R U R' in the green-orange (pair 1) frame puts that slot's pieces on top; inserting the
  // green-red pair there instead puts its pieces in another slot.
  it('names the slot holding a stuck edge', () => {
    // Pair 0's edge FR swapped into pair 1's slot FL, keeping everything else home.
    const s = { ...SOLVED, ep: [0, 1, 2, 3, 4, 5, 6, 7, 9, 8, 10, 11] };
    const pairs = recognizePairs(s)!;
    expect(pairs[0]).toEqual({ pair: 0, kind: 'stuck', corner: null, edge: 1 });
    expect(pairs[1]).toEqual({ pair: 1, kind: 'stuck', corner: null, edge: 0 });
    expect(pairs[2].kind).toBe('solved');
  });

  it('names the slot holding a stuck corner', () => {
    const s = { ...SOLVED, cp: [3, 1, 2, 0, 4, 5, 6, 7] };
    const pairs = recognizePairs(s)!;
    expect(pairs[0]).toEqual({ pair: 0, kind: 'stuck', corner: 3, edge: null });
    expect(pairs[3]).toEqual({ pair: 3, kind: 'stuck', corner: 0, edge: null });
  });

  it('names both pieces when they are stuck in different slots', () => {
    const s = {
      ...SOLVED,
      cp: [1, 0, 2, 3, 4, 5, 6, 7],
      ep: [0, 1, 2, 3, 4, 5, 6, 7, 10, 9, 8, 11],
    };
    expect(recognizePairs(s)![0]).toEqual({ pair: 0, kind: 'stuck', corner: 1, edge: 2 });
  });

  it('finds stuck pieces made with real turns', () => {
    // Take the green-red pair out to the top, then insert it into another slot.
    const out = applyTurns(SOLVED, turnsOf("R U R'", pairFrame(0)));
    const into = (alg: string, pair: number) =>
      recognizePairs(applyTurns(out, turnsOf(alg, pairFrame(pair))))![0];
    expect(into("U R U' R'", 3)).toEqual({ pair: 0, kind: 'stuck', corner: 3, edge: 3 });
    expect(into("U' R U R'", 3)).toEqual({ pair: 0, kind: 'stuck', corner: null, edge: 3 });
    expect(into("U2 R U R'", 1)).toEqual({ pair: 0, kind: 'stuck', corner: 1, edge: null });
    expect(into("R U R'", 2)).toEqual({ pair: 0, kind: 'stuck', corner: null, edge: 2 });
  });

  it('a piece in its own slot turned wrong is a case, not stuck', () => {
    for (let p = 0; p < 4; p++) {
      for (let n = 25; n <= 41; n++) {
        const s = casePosition(p, n, 0);
        expect(recognizePairs(s)![p].kind).toBe('case');
      }
      // Only the corner twisted in place, edge home: a both-in-slot case.
      const [c] = PAIRS[p];
      const co = [...SOLVED.co];
      co[c] = 1;
      const twisted = { ...SOLVED, co };
      const status = asCase(recognizePairs(twisted)![p]);
      expect(status.f2lCase.group).toBe('both-in-slot');
    }
  });
});

describe('folding the U turn into the algorithm', () => {
  /** Pair 0 in case `n` placed so that the table's U turn is `auf`. */
  const find = (n: number, auf: number) =>
    asCase(recognizePairs(casePosition(0, n, (4 - auf) % 4))![0]);

  it("case 3 at U' gives R U' R' and no U turn first", () => {
    const p = find(3, 3);
    expect(p.f2lCase.number).toBe(3);
    expect(p).toMatchObject({ pre: 0, alg: "R U' R'", turns: 3 });
  });

  it('case 3 at U makes U2 the first turn', () => {
    expect(find(3, 1)).toMatchObject({ pre: 0, alg: "U2 R U' R'", turns: 4 });
  });

  it('case 21 at U2 drops its U2', () => {
    expect(find(21, 2)).toMatchObject({ pre: 0, alg: "R U R' U R U' R'", turns: 7 });
  });

  it('case 1 at U keeps the U turn first', () => {
    expect(find(1, 1)).toMatchObject({ pre: 1, alg: "R U R'", turns: 4 });
  });

  it("does not count case 24's y' rotation as a turn", () => {
    expect(find(24, 0)).toMatchObject({
      pre: 0,
      alg: "y' R' U' R U2 R' U' R U R' U' R",
      turns: 11,
    });
    expect(find(24, 1)).toMatchObject({ pre: 1, turns: 12 });
  });

  it('with no U turn needed the algorithm is shown as written', () => {
    expect(find(5, 0)).toMatchObject({ pre: 0, alg: "U' R U' R' U R U R'", turns: 8 });
  });
});

describe('recognizePairs', () => {
  it('is null with the cross broken', () => {
    expect(recognizePairs(applyAlg(SOLVED, 'R'))).toBeNull();
    expect(recognizePairs(applyAlg(SOLVED, 'U'))).toBeNull();
  });

  it('gives 4 solved pairs on a solved cube', () => {
    expect(recognizePairs(SOLVED)).toEqual([0, 1, 2, 3].map((pair) => ({ pair, kind: 'solved' })));
  });

  it('ignores the last layer', () => {
    const s = applyAlg(SOLVED, "D R' D' R D R' D' R"); // our D is your top
    expect(recognizePairs(applyAlg(SOLVED, 'D2'))).toEqual(recognizePairs(SOLVED));
    expect(recognizePairs(s)).not.toBeNull();
  });
});

describe('suggestPair', () => {
  const c = (pair: number, turns: number): PairStatus => ({
    ...asCase(recognizePairs(casePosition(pair, 1, 0))![pair]),
    turns,
  });

  it('picks the fewest turns', () => {
    expect(suggestPair([c(0, 8), c(1, 3), c(2, 5), { pair: 3, kind: 'solved' }])).toBe(1);
  });

  it('gives ties to the lower pair', () => {
    expect(suggestPair([{ pair: 0, kind: 'solved' }, c(1, 4), c(2, 3), c(3, 3)])).toBe(2);
    expect(suggestPair([c(3, 3), c(2, 3)])).toBe(2);
  });

  it('is null when every pair is solved or stuck', () => {
    expect(suggestPair(recognizePairs(SOLVED)!)).toBeNull();
    expect(
      suggestPair([
        { pair: 0, kind: 'stuck', corner: null, edge: 1 },
        { pair: 1, kind: 'stuck', corner: null, edge: 0 },
        { pair: 2, kind: 'solved' },
        { pair: 3, kind: 'solved' },
      ]),
    ).toBeNull();
  });
});

/** Do a taking-out insert: its U turns, then `alg` with `slot` at your front-right. */
const doInsert = (s: CubeState, slot: number, pre: number, alg: string): CubeState =>
  applyTurns(applyTurns(s, D(pre)), turnsOf(alg, pairFrame(slot)));

/** Stuck with the corner in one wrong slot and the edge in another. */
const inTwoWrongSlots = (p: PairStatus): boolean =>
  p.kind === 'stuck' && p.corner !== null && p.edge !== null && p.corner !== p.edge;

describe('takeOut', () => {
  it('shows the insert for two pairs stuck in each other', () => {
    const s = applyAlg(SOLVED, "F D F' D L D L' F D F'");
    expect(takeOut(s, recognizePairs(s)!)).toEqual({
      slot: 0,
      next: 1,
      frame: pairFrame(0),
      pre: 0,
      alg: "R U' R'",
    });
    expect(COLOR_NAMES[pairFrame(0).F]).toBe('red');
  });

  it('is null when a pair is a case, and when F2L is done', () => {
    const s = casePosition(0, 1, 0);
    expect(takeOut(s, recognizePairs(s)!)).toBeNull();
    expect(takeOut(SOLVED, recognizePairs(SOLVED)!)).toBeNull();
  });

  it('always finds the best insert when every unsolved pair is stuck', () => {
    const random = seededRandom(100);
    let checked = 0;
    while (checked < 500) {
      const s = randomCrossDone(random);
      const pairs = recognizePairs(s)!;
      if (pairs.some((p) => p.kind === 'case') || pairs.every((p) => p.kind === 'solved')) continue;
      checked++;
      const out = takeOut(s, pairs);
      if (out === null) {
        // Very rare: one insert can't free both pieces of any pair.
        expect(pairs.every((p) => p.kind === 'solved' || inTwoWrongSlots(p))).toBe(true);
        continue;
      }
      expect(out.frame).toBe(pairFrame(out.slot));

      /** Every try that counts, in the tie-break order: slot, insert, U turn. */
      const tries = pairs
        .filter((p) => p.kind !== 'solved')
        .flatMap(({ pair: slot }) =>
          ["R U R'", "R U' R'", "R U2 R'"].flatMap((alg) =>
            [0, 1, 2, 3].flatMap((pre) => {
              const after = doInsert(s, slot, pre, alg);
              if (!crossDone(after)) return [];
              if (pairs.some((p) => p.kind === 'solved' && !pairHome(after, p.pair))) return [];
              const now = recognizePairs(after)!;
              const next = suggestPair(now);
              if (next === null) return [];
              const insert = 3 + (pre === 0 ? 0 : 1);
              return [{ slot, alg, pre, next, insert, total: insert + asCase(now[next]).turns }];
            }),
          ),
        );
      // sort is stable, so ties keep the order above.
      const [best] = [...tries].sort((a, b) => a.total - b.total || a.insert - b.insert);
      expect({ slot: out.slot, alg: out.alg, pre: out.pre, next: out.next }).toEqual({
        slot: best.slot,
        alg: best.alg,
        pre: best.pre,
        next: best.next,
      });

      const next = pairs[out.next];
      if (next.kind !== 'stuck') throw new Error(`next is ${next.kind}`);
      expect([next.corner, next.edge]).toContain(out.slot);
    }
  });

  it('is null when no single insert works, and any insert leads to help again', () => {
    const s: CubeState = {
      cp: [3, 2, 1, 0, 7, 5, 6, 4],
      co: [0, 2, 2, 1, 2, 2, 2, 1],
      ep: [0, 1, 2, 3, 5, 7, 4, 6, 9, 8, 11, 10],
      eo: [0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1],
    };
    const pairs = recognizePairs(s)!;
    expect(pairs.every(inTwoWrongSlots)).toBe(true);
    expect(takeOut(s, pairs)).toBeNull();
    let tried = 0;
    for (const { pair: slot } of pairs) {
      for (const alg of ["R U R'", "R U' R'", "R U2 R'"]) {
        for (const pre of [0, 1, 2, 3]) {
          const after = doInsert(s, slot, pre, alg);
          const now = recognizePairs(after);
          if (now === null) continue; // the cross is broken
          tried++;
          expect(suggestPair(now) !== null || takeOut(after, now) !== null).toBe(true);
        }
      }
    }
    expect(tried).toBeGreaterThan(0);
  });
});

describe('takeOutFor', () => {
  type Stuck = Extract<PairStatus, { kind: 'stuck' }>;
  const kinds: Record<string, (p: Stuck) => boolean> = {
    'a stuck edge': (p) => p.corner === null,
    'a stuck corner': (p) => p.edge === null,
    'both stuck in one slot': (p) => p.corner !== null && p.corner === p.edge,
    'both stuck, in two slots': inTwoWrongSlots,
  };

  it('is null for a pair that is not stuck, or without the cross', () => {
    expect(takeOutFor(casePosition(0, 1, 0), 0)).toBeNull();
    expect(takeOutFor(SOLVED, 2)).toBeNull();
    expect(takeOutFor(applyAlg(SOLVED, 'F'), 0)).toBeNull();
  });

  it.each(Object.keys(kinds))('puts the pair in and keeps the solved ones in: %s', (kind) => {
    const random = seededRandom(200);
    let checked = 0;
    let whileAnotherIsACase = 0;
    while (checked < 40) {
      const s = randomCrossDone(random);
      const pairs = recognizePairs(s)!;
      const stuck = pairs.find((p): p is Stuck => p.kind === 'stuck' && kinds[kind](p));
      if (!stuck) continue;
      checked++;
      if (pairs.some((p) => p.kind === 'case')) whileAnotherIsACase++;

      const out = takeOutFor(s, stuck.pair)!;
      let state = s;
      for (const { slot, pre, alg } of out.inserts) {
        const before = recognizePairs(state)!.filter((p) => p.kind === 'solved');
        state = doInsert(state, slot, pre, alg);
        expect(crossDone(state)).toBe(true);
        expect(before.every((p) => pairHome(state, p.pair))).toBe(true);
      }
      expect(recognizePairs(state)![stuck.pair]).toEqual(out.status);
      state = applyTurns(
        applyTurns(state, D(out.status.pre)),
        turnsOf(out.status.alg, out.status.frame),
      );
      expect(pairHome(state, stuck.pair)).toBe(true);
      const solved = pairs.filter((p) => p.kind === 'solved');
      expect(solved.every((p) => pairHome(state, p.pair))).toBe(true);

      const total = out.inserts.reduce((sum, i) => sum + i.moves, 0) + out.status.turns;
      expect(out.moves).toBe(total);
      if (out.inserts.length === 2) {
        expect(inTwoWrongSlots(stuck)).toBe(true);
        continue;
      }
      // No other single insert is shorter.
      for (const { pair: slot } of pairs.filter((p) => p.kind !== 'solved')) {
        for (const alg of ["R U R'", "R U' R'", "R U2 R'"]) {
          for (const pre of [0, 1, 2, 3]) {
            const now = recognizePairs(doInsert(s, slot, pre, alg));
            if (!now || !solved.every((p) => now[p.pair].kind === 'solved')) continue;
            const after = now[stuck.pair];
            if (after.kind !== 'case') continue;
            expect(3 + (pre ? 1 : 0) + after.turns).toBeGreaterThanOrEqual(out.moves);
          }
        }
      }
    }
    expect(whileAnotherIsACase).toBeGreaterThan(0);
  });

  it('always has an answer, with two inserts at most', () => {
    const random = seededRandom(300);
    let two = 0;
    for (let i = 0; i < 3000; i++) {
      const s = randomCrossDone(random);
      for (const p of recognizePairs(s)!) {
        if (p.kind !== 'stuck') continue;
        const out = takeOutFor(s, p.pair);
        expect(out).not.toBeNull();
        if (out!.inserts.length === 2) two++;
      }
    }
    expect(two).toBeGreaterThan(0);
  }, 30_000);
});
