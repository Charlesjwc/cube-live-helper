import { describe, expect, it } from 'vitest';
import { SOLVED, parseFaceTurn, type CubeState, type FaceTurn } from './cube';
import {
  pairFrame,
  recognizePairs,
  suggestPair,
  takeOutFor,
  type CaseStatus,
  type PairStatus,
} from './f2l';
import { reviewF2l } from './f2lReview';
import { applyTurns, casePosition, randomCrossDone, seededRandom, turnsOf } from './f2l.fixture';
import { groupMoves } from './timing';
import { LL_FRAMES, invertTurns, simplifyTurns, withUFirst } from './moves';
import { crossDone, f2lDone } from './stages';
import { ALGORITHMS } from './algorithms';

/** The reported turns of a case's shown U turn first and algorithm. */
const shownTurns = (s: CaseStatus): FaceTurn[] => turnsOf(withUFirst(s.pre, s.alg), s.frame);

/** The solved pairs; none when the cross is not done. */
const solvedSet = (state: CubeState) =>
  (recognizePairs(state) ?? []).filter((p) => p.kind === 'solved').map((p) => p.pair);

interface Planned {
  pair: number;
  number: number;
  from: number;
  to: number;
}

/**
 * Solve F2L from a cross-done state, one suggested pair at a time with its shown algorithm.
 * Returns null when a step does not put in exactly one new pair (or a pair is stuck), so the
 * caller can pick another position.
 */
function solveWithShown(start: CubeState): { turns: FaceTurn[]; planned: Planned[] } | null {
  let state = start;
  const turns: FaceTurn[] = [];
  const planned: Planned[] = [];
  while (!f2lDone(state)) {
    const pairs = recognizePairs(state)!;
    const pair = suggestPair(pairs);
    if (pair === null) return null;
    const status = pairs[pair] as CaseStatus;
    const before = solvedSet(state);
    const step = shownTurns(status);
    state = applyTurns(state, step);
    const after = solvedSet(state);
    if (after.length !== before.length + 1 || !after.includes(pair)) return null;
    planned.push({
      pair,
      number: status.f2lCase.number,
      from: turns.length,
      to: turns.length + step.length - 1,
    });
    turns.push(...step);
  }
  return { turns, planned };
}

/** A random cross-done position with no pair solved that solveWithShown can finish. */
function findSolve(seed: number) {
  const random = seededRandom(seed);
  for (let i = 0; i < 500; i++) {
    const start = randomCrossDone(random);
    if (solvedSet(start).length !== 0) continue;
    const solve = solveWithShown(start);
    if (solve && solve.planned.length === 4) return { start, ...solve };
  }
  throw new Error('No position found');
}

/** The shown algorithm for `pair`; null unless it is a case and only this pair goes in. */
function insertOnly(state: CubeState, pair: number): FaceTurn[] | null {
  const status = recognizePairs(state)![pair];
  if (status.kind !== 'case') return null;
  const step = shownTurns(status);
  const after = solvedSet(applyTurns(state, step));
  const expected = [...solvedSet(state), pair].sort();
  return JSON.stringify(after) === JSON.stringify(expected) ? step : null;
}

/** Random positions with the cross done and no pair home. */
function* openPositions(seed: number) {
  const random = seededRandom(seed);
  for (let i = 0; i < 5000; i++) {
    const start = randomCrossDone(random);
    if (solvedSet(start).length === 0) yield start;
  }
}

/** The pairs home when the cross was done, which are listed first and have no turns. */
const withCross = (pairs: number[], at = -1) =>
  pairs.map((pair) => ({ pair, status: { pair, kind: 'solved' }, fromTurn: at + 1, toTurn: at }));

describe('reviewF2l', () => {
  it('four pairs each inserted with the shown algorithm: four standard reviews in order', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { start, turns, planned } = findSolve(seed);
      const reviews = reviewF2l(start, turns);
      expect(
        reviews.map((r) => ({
          pair: r.pair,
          number: r.status.kind === 'case' ? r.status.f2lCase.number : null,
          from: r.fromTurn,
          to: r.toTurn,
          standard: r.standard,
        })),
      ).toEqual(planned.map((p) => ({ ...p, standard: true })));
      // The pairs solved before each one, for the picture.
      expect(reviews.map((r) => r.solvedBefore.length)).toEqual([0, 1, 2, 3]);
      // In these solves the suggested pair is always one of the shortest.
      expect(reviews.map((r) => r.shorter)).toEqual([null, null, null, null]);
      expect(reviews.map((r) => r.hadChoice)).toEqual(
        planned.map(({ pair, from }) =>
          recognizePairs(applyTurns(start, turns.slice(0, from)))!.some(
            (p) => p.kind === 'case' && p.pair !== pair,
          ),
        ),
      );
      expect(reviews[1].solvedBefore).toEqual([planned[0].pair]);
    }
  });

  it("a pair inserted another way is not standard; an extra U U' still is", () => {
    const start = casePosition(0, 1, 0);
    const status = recognizePairs(start)![0] as CaseStatus;
    expect(status.f2lCase.number).toBe(1);
    const shown = shownTurns(status);
    const frame = pairFrame(0);
    // Another way: first move the pieces with a few turns of the slot's face (no pair goes in
    // on the way), then insert from there with that case's algorithm.
    let tried = 0;
    for (const first of ["R U R'", "R U2 R'", "R U' R'", "R' U R", "R' U' R", "R' U2 R"]) {
      const firstTurns = turnsOf(first, frame);
      const mid = applyTurns(start, firstTurns);
      const midStatus = recognizePairs(mid)?.[0];
      if (midStatus?.kind !== 'case' || solvedSet(mid).length !== 3) continue;
      const yours = [...firstTurns, ...shownTurns(midStatus)];
      const solvedOnTheWay = yours
        .slice(0, -1)
        .some((_, k) => solvedSet(applyTurns(start, yours.slice(0, k + 1))).includes(0));
      if (solvedOnTheWay || !f2lDone(applyTurns(start, yours))) continue;
      // Some of these merge into exactly the shown turns: those are the standard algorithm.
      const same = JSON.stringify(simplifyTurns(yours)) === JSON.stringify(simplifyTurns(shown));
      if (same) continue;
      tried++;
      const own = reviewF2l(start, yours);
      expect(own).toHaveLength(4);
      expect(own[3]).toMatchObject({ pair: 0, standard: false, fromTurn: 0 });
      expect(own[3].toTurn).toBe(yours.length - 1);
      expect(own[3].status.kind === 'case' && own[3].status.f2lCase.number).toBe(1);
    }
    expect(tried).toBeGreaterThan(0);

    // U U' in the middle cancels out.
    const withUU = [...shown.slice(0, 2), ...turnsOf("U U'", frame), ...shown.slice(2)];
    const uu = reviewF2l(start, withUU);
    expect(uu).toHaveLength(4);
    expect(uu[3].standard).toBe(true);
    expect(uu[3].toTurn).toBe(withUU.length - 1);
  });

  it('a U2 reported as U U, and a U turn first made in two goes, still count as standard', () => {
    // Find a pair 0 case whose shown algorithm has a U2 and whose U turn first is a U.
    let found = false;
    for (let n = 1; n <= 41 && !found; n++) {
      for (let a = 0; a < 4 && !found; a++) {
        const start = casePosition(0, n, a);
        const pairs = recognizePairs(start)!;
        const status = pairs[0];
        if (status.kind !== 'case' || status.pre !== 1 || !status.alg.split(' ').includes('U2'))
          continue;
        if (pairs.some((p) => p.pair !== 0 && p.kind !== 'solved')) continue;
        found = true;
        const frame = pairFrame(0);
        // U' then U2 for the U first; each U2 of the algorithm as U U.
        const algTurns = status.alg
          .split(' ')
          .flatMap((t) => (t === 'U2' ? ['U', 'U'] : [t]))
          .join(' ');
        const yours = [...turnsOf("U' U2", frame), ...turnsOf(algTurns, frame)];
        expect(f2lDone(applyTurns(start, yours))).toBe(true);
        const reviews = reviewF2l(start, yours);
        expect(reviews).toHaveLength(4);
        expect(reviews[3].standard).toBe(true);
      }
    }
    expect(found).toBe(true);
  });

  it('a pair stuck at its starting point, taken out and inserted: stuck with its slots', () => {
    // Random positions with a pair's corner and edge both in another pair's slot.
    const random = seededRandom(7);
    let checked = 0;
    for (let i = 0; i < 2000 && checked < 3; i++) {
      const start = randomCrossDone(random);
      const pairs = recognizePairs(start)!;
      const stuck = pairs.find(
        (p): p is Extract<PairStatus, { kind: 'stuck' }> =>
          p.kind === 'stuck' && p.corner !== null && p.corner === p.edge,
      );
      if (!stuck) continue;
      // Take it out of the slot it is in (R U R' at that slot's front-right), then insert it.
      const takeOut = turnsOf("R U R'", pairFrame(stuck.corner!));
      const out = applyTurns(start, takeOut);
      const after = recognizePairs(out)!;
      // Only use positions where taking it out puts no pair in and makes it a case.
      if (solvedSet(out).some((p) => !solvedSet(start).includes(p))) continue;
      const now = after[stuck.pair];
      if (now.kind !== 'case') continue;
      const insert = shownTurns(now);
      const end = applyTurns(out, insert);
      const newlySolved = solvedSet(end).filter((p) => !solvedSet(start).includes(p));
      if (newlySolved.length !== 1 || newlySolved[0] !== stuck.pair) continue;
      checked++;
      const reviews = reviewF2l(start, [...takeOut, ...insert]);
      const home = solvedSet(start).length;
      expect(reviews).toHaveLength(home + 1);
      expect(reviews[home]).toMatchObject({
        pair: stuck.pair,
        status: stuck,
        fromTurn: 0,
        toTurn: takeOut.length + insert.length - 1,
      });
    }
    expect(checked).toBe(3);
  });

  it('a pair taken out by the next insert and put back later is listed once, the other for its split', () => {
    let checked = 0;
    for (let seed = 21; seed < 80 && checked < 3; seed++) {
      const { start, turns, planned } = findSolve(seed);
      const [first, second] = planned;
      // The first pair in, taken out again (its turns backwards), the second pair in, then
      // the first pair again with its shown algorithm from there.
      const firstTurns = turns.slice(first.from, first.to + 1);
      const out = [...firstTurns, ...invertTurns(firstTurns)];
      const secondTurns = turns.slice(second.from, second.to + 1);
      const afterSecond = applyTurns(start, [...out, ...secondTurns]);
      const status = recognizePairs(afterSecond)![first.pair];
      if (status.kind !== 'case') continue;
      const again = shownTurns(status);
      const end = applyTurns(afterSecond, again);
      if (solvedSet(end).length !== 2) continue;
      checked++;
      const all = [...out, ...secondTurns, ...again];
      const reviews = reviewF2l(start, all);
      // With the first pair out, the second going in still made one pair: no split. The second
      // split ends when both are in, and the second pair is the one not listed yet.
      expect(reviews.map((r) => [r.pair, r.fromTurn, r.toTurn, r.standard])).toEqual([
        [first.pair, 0, firstTurns.length - 1, true],
        [second.pair, firstTurns.length, all.length - 1, false],
      ]);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("two pairs going in on one turn are both listed, in pair order; the turns are the first one's", () => {
    // R U R' takes out the front-right pair and R' U R the back-right one; together they are
    // R U R2 U R. Undone, its last turn (R') puts both pairs in at once.
    const frame = pairFrame(0);
    let checked = 0;
    for (const a of ['U', 'U2', "U'"]) {
      for (const b of ['U', 'U2', "U'"]) {
        const setup = turnsOf(`R ${a} R2 ${b} R`, frame);
        const start = applyTurns(SOLVED, setup);
        if (!crossDone(start) || solvedSet(start).length !== 2) continue;
        const undo = invertTurns(setup);
        const reviews = reviewF2l(start, undo);
        const pairsOut = [0, 1, 2, 3].filter((p) => !solvedSet(start).includes(p));
        const last = undo.length - 1;
        expect(reviews.map((r) => [r.pair, r.fromTurn, r.toTurn])).toEqual([
          ...solvedSet(start).map((p) => [p, 0, -1]),
          [pairsOut[0], 0, last],
          [pairsOut[1], last + 1, last],
        ]);
        expect(reviews[3]).toMatchObject({
          status: { kind: 'solved' },
          joined: false,
          standardMoves: null,
          shorter: null,
        });
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('a pair home at its starting point but with turns is still listed', () => {
    // The third split ends with pairs 0 and 3 going in while pair 2 is out; then pair 2 is back.
    const turns = "B D B' R D' R2 D R B D' B'".split(' ').map((t) => parseFaceTurn(t)!);
    const reviews = reviewF2l(applyTurns(SOLVED, invertTurns(turns)), turns);
    expect(reviews.map((r) => [r.pair, r.status.kind, r.fromTurn, r.toTurn])).toEqual([
      [1, 'solved', 0, -1],
      [2, 'solved', 0, -1],
      [0, 'stuck', 0, 7],
      [3, 'solved', 8, 10],
    ]);
    expect(reviews[3]).toMatchObject({ standard: false, standardMoves: null, shorter: null });
  });

  it('A in, A out, B in, C in, A back lists A, C and B', () => {
    let checked = 0;
    for (const start of openPositions(41)) {
      // C comes before B in pair order: both went in during the second split.
      const [a, b, c] = [3, 2, 0];
      const aIn = insertOnly(start, a);
      const bIn = insertOnly(start, b);
      if (!aIn || !bIn) continue;
      const afterB = applyTurns(start, bIn);
      const cIn = insertOnly(afterB, c);
      if (!cIn) continue;
      const aBack = insertOnly(applyTurns(afterB, cIn), a);
      if (!aBack) continue;
      const cEnd = 2 * aIn.length + bIn.length + cIn.length - 1;
      const turns = [...aIn, ...invertTurns(aIn), ...bIn, ...cIn, ...aBack];
      const reviews = reviewF2l(start, turns);
      expect(reviews.map((r) => [r.pair, r.fromTurn, r.toTurn])).toEqual([
        [a, 0, aIn.length - 1],
        [c, aIn.length, cEnd],
        [b, cEnd + 1, turns.length - 1],
      ]);
      expect(reviews[2].status.kind).toBe('solved');
      if (++checked === 3) break;
    }
    expect(checked).toBe(3);
  });

  it('every case with every U turn first, done exactly: standard, with the same count', () => {
    for (let pair = 0; pair < 4; pair++) {
      for (let n = 1; n <= 41; n++) {
        for (let a = 0; a < 4; a++) {
          const start = casePosition(pair, n, a);
          const status = recognizePairs(start)![pair];
          if (status.kind !== 'case') throw new Error(`case ${n} not recognized`);
          const shown = shownTurns(status);
          const review = reviewF2l(start, shown).find((r) => r.pair === pair)!;
          expect(review.standard, `case ${n}, U turn ${a}`).toBe(true);
          expect(review.standardMoves).toBe(
            groupMoves(shown.slice(review.fromTurn, review.toTurn + 1)).length,
          );
        }
      }
    }
  });

  it('a pair starting with the face the last one ended with is joined to it', () => {
    let checked = 0;
    for (const start of openPositions(42)) {
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [1, 0],
        [0, 3],
      ]) {
        const first = insertOnly(start, a);
        const second = first && insertOnly(applyTurns(start, first), b);
        if (!first || !second || first.at(-1)!.face !== second[0].face) continue;
        const turns = [...first, ...second];
        const [one, two] = reviewF2l(start, turns);
        expect([one.pair, one.joined, two.pair, two.joined]).toEqual([a, false, b, true]);
        expect(two.standard).toBe(true);
        const own = groupMoves(second).length;
        expect(two.standardMoves).toBe(own);
        // The splits table: one less, because the joined move is in the first pair.
        expect(groupMoves(turns).length - groupMoves(first).length).toBe(own - 1);
        checked++;
      }
      if (checked >= 5) break;
    }
    expect(checked).toBeGreaterThanOrEqual(5);
  });

  it('lists nothing after F2L is first done, whatever the last-layer algorithm', () => {
    const start = casePosition(0, 1, 0);
    const insert = shownTurns(recognizePairs(start)![0] as CaseStatus);
    expect(ALGORITHMS).toHaveLength(31);
    for (const { name, alg } of ALGORITHMS) {
      for (const frame of LL_FRAMES) {
        const reviews = reviewF2l(start, [...insert, ...turnsOf(alg, frame)]);
        expect(
          reviews.map((r) => [r.pair, r.toTurn]),
          name,
        ).toEqual([
          [1, -1],
          [2, -1],
          [3, -1],
          [0, insert.length - 1],
        ]);
      }
    }
  });

  it('lists only the pairs that went in when the solve stops during F2L', () => {
    const { start, turns, planned } = findSolve(13);
    const reviews = reviewF2l(start, turns.slice(0, planned[1].to + 3));
    expect(reviews.map((r) => r.pair)).toEqual([planned[0].pair, planned[1].pair]);
  });

  it('a break in the cross does not start over, short or long', () => {
    const { start, turns, planned } = findSolve(12);
    const cut = planned[0].to + 1;
    // The cross is broken for 3 or 11 turns, and nothing is put in or taken out.
    for (const alg of ["F B F' B'", "F B F B F B B' F' B' F' B' F'"]) {
      const wiggle = turnsOf(alg, pairFrame(0));
      const all = [...turns.slice(0, cut), ...wiggle, ...turns.slice(cut)];
      const reviews = reviewF2l(start, all);
      expect(reviews.map((r) => r.pair)).toEqual(planned.map((p) => p.pair));
      // The second pair's turns start right after the first pair went in, wiggle included (it
      // simplifies to nothing, so it is still the standard algorithm).
      expect(reviews[1].fromTurn).toBe(cut);
      expect(reviews[1].standard).toBe(true);
    }
  });

  it('pairs home when the cross was done are listed first, without turns; a solve that never does the cross is empty', () => {
    const start = casePosition(0, 1, 0);
    const reviews = reviewF2l(start, shownTurns(recognizePairs(start)![0] as CaseStatus));
    expect(reviews.slice(0, 3)).toMatchObject(withCross([1, 2, 3]));
    expect(reviews[3]).toMatchObject({ pair: 0, solvedBefore: [1, 2, 3], hadChoice: false });

    // One pair home: the first pair of a whole solve is already in, and the other three follow.
    const solve = findSolve(14);
    const cut = solve.planned[0].to + 1;
    const [first, ...rest] = solve.planned.map((p) => p.pair);
    const after = reviewF2l(
      applyTurns(solve.start, solve.turns.slice(0, cut)),
      solve.turns.slice(cut),
    );
    expect(after.slice(0, 1)).toMatchObject(withCross([first]));
    expect(after.map((r) => r.pair)).toEqual([first, ...rest]);
    expect(after[1].fromTurn).toBe(0);

    const noCross = applyTurns(SOLVED, turnsOf('F', pairFrame(0)));
    expect(crossDone(noCross)).toBe(false);
    expect(reviewF2l(noCross, turnsOf("R U R' U'", pairFrame(0)))).toEqual([]);
    expect(reviewF2l(start, [])).toMatchObject(withCross([1, 2, 3]));
  });

  it('the cross done only partway through: the first starting point is there', () => {
    const start = casePosition(0, 1, 0);
    const shown = shownTurns(recognizePairs(start)![0] as CaseStatus);
    const f = turnsOf('F', pairFrame(0));
    const scrambled = applyTurns(start, f);
    const reviews = reviewF2l(scrambled, [...invertTurns(f), ...shown]);
    expect(reviews.slice(0, 3)).toMatchObject(withCross([1, 2, 3], 0));
    expect(reviews).toHaveLength(4);
    expect(reviews[3]).toMatchObject({
      pair: 0,
      fromTurn: 1,
      toTurn: shown.length,
      standard: true,
    });
  });
});

describe('the shorter choice', () => {
  /** Random cross-done positions with the statuses of their pairs. */
  function* positions(seed: number) {
    const random = seededRandom(seed);
    for (let i = 0; i < 5000; i++) {
      const start = randomCrossDone(random);
      yield { start, pairs: recognizePairs(start)! };
    }
  }
  const isCase = (p: PairStatus): p is CaseStatus => p.kind === 'case';
  const count = (status: CaseStatus) => groupMoves(shownTurns(status)).length;
  /** The other pairs that were a case, fewest moves first. */
  const others = (pairs: PairStatus[], pair: number) =>
    pairs
      .filter(isCase)
      .filter((p) => p.pair !== pair)
      .map((status) => ({ status, moves: count(status) }))
      .sort((a, b) => a.moves - b.moves || a.status.pair - b.status.pair);

  it('is the pair with the fewest moves when that is lower, and null for a tie or the shortest', () => {
    const seen = { shorter: 0, tie: 0, shortest: 0 };
    for (const { start, pairs } of positions(31)) {
      for (const status of pairs.filter(isCase)) {
        const step = insertOnly(start, status.pair);
        if (!step) continue;
        const review = reviewF2l(start, step).at(-1)!;
        const [best] = others(pairs, status.pair);
        expect(review.hadChoice).toBe(best !== undefined);
        if (!best) continue;
        if (best.moves < count(status)) {
          seen.shorter++;
          expect(review.shorter).toEqual(best);
        } else {
          seen[best.moves === count(status) ? 'tie' : 'shortest']++;
          expect(review.shorter).toBeNull();
        }
      }
      if (Object.values(seen).every((n) => n >= 20)) break;
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThanOrEqual(20);
  });

  it('is never there for the pair the helper suggested', () => {
    const random = seededRandom(33);
    for (let n = 0; n < 2000;) {
      const start = randomCrossDone(random);
      const pairs = recognizePairs(start)!;
      const suggested = suggestPair(pairs);
      if (suggested === null) continue;
      n++;
      const reviews = reviewF2l(start, shownTurns(pairs[suggested] as CaseStatus));
      expect(reviews.find((r) => r.pair === suggested)!.shorter).toBeNull();
    }
  });

  it('for a stuck pair it takes fewer moves than taking it out and putting it in', () => {
    const seen = { shorter: 0, notShorter: 0, without: 0 };
    for (const { start, pairs } of positions(32)) {
      const stuck = pairs.find((p) => p.kind === 'stuck');
      if (!stuck || stuck.kind !== 'stuck') continue;
      // Take its pieces out, then insert it.
      const out = turnsOf("R U R'", pairFrame(stuck.corner ?? stuck.edge!));
      const now = recognizePairs(applyTurns(start, out))![stuck.pair];
      if (now.kind !== 'case') continue;
      const home = solvedSet(start).length;
      const reviews = reviewF2l(start, [...out, ...shownTurns(now)]);
      if (reviews.length !== home + 1 || reviews[home].pair !== stuck.pair) continue;
      const best = others(pairs, stuck.pair)[0] ?? null;
      const { moves } = takeOutFor(start, stuck.pair)!;
      const isShorter = best !== null && best.moves < moves;
      expect(reviews[home]).toMatchObject({
        status: stuck,
        standardMoves: moves,
        hadChoice: best !== null,
      });
      expect(reviews[home].shorter).toEqual(isShorter ? best : null);
      seen[best === null ? 'without' : isShorter ? 'shorter' : 'notShorter']++;
      if (seen.shorter >= 10 && seen.notShorter >= 1 && seen.without >= 3) break;
    }
    expect(seen.shorter).toBeGreaterThanOrEqual(10);
    expect(seen.without).toBeGreaterThanOrEqual(3);
  });
});

it('a stuck pair done exactly as its standard is standard, and with another turn it is not', () => {
  const random = seededRandom(51);
  const seen = { oneInsert: 0, twoInserts: 0 };
  for (let i = 0; i < 20000 && (seen.oneInsert < 20 || seen.twoInserts < 2); i++) {
    const start = randomCrossDone(random);
    const stuck = recognizePairs(start)!.find((p) => p.kind === 'stuck');
    if (!stuck) continue;
    const out = takeOutFor(start, stuck.pair)!;
    const turns = [...out.inserts, out.status].flatMap((a) =>
      turnsOf(withUFirst(a.pre, a.alg), a.frame),
    );
    const home = solvedSet(start).length;
    const reviews = reviewF2l(start, turns);
    // Only when no other pair goes in on the way.
    if (reviews.length !== home + 1 || reviews[home].pair !== stuck.pair) continue;
    seen[out.inserts.length === 1 ? 'oneInsert' : 'twoInserts']++;
    expect(reviews[home]).toMatchObject({ standard: true, standardMoves: out.moves, takeOut: out });
    const [first, ...rest] = turns;
    const longer = [first, first, ...invertTurns([first]), ...rest];
    expect(reviewF2l(start, longer)[home].standard).toBe(true); // undone turns don't count
    const u: FaceTurn = { face: 'U', amount: 1 };
    expect(reviewF2l(start, [u, ...turns, ...invertTurns([u])])[home]?.standard).not.toBe(true);
  }
  expect(seen.oneInsert).toBeGreaterThanOrEqual(20);
  expect(seen.twoInserts).toBeGreaterThanOrEqual(2);
});
