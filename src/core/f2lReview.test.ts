import { describe, expect, it } from 'vitest';
import { SOLVED, type CubeState, type FaceTurn } from './cube';
import { pairFrame, recognizePairs, suggestPair, type PairStatus } from './f2l';
import { reviewF2l } from './f2lReview';
import { applyTurns, casePosition, randomCrossDone, seededRandom, turnsOf } from './f2l.fixture';
import { invertTurns, simplifyTurns } from './moves';
import { crossDone, f2lDone } from './stages';

type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
const PRE_TEXT = ['', 'U', 'U2', "U'"];

/** The reported turns of a case's shown U turn first and algorithm. */
const shownTurns = (s: CaseStatus): FaceTurn[] =>
  turnsOf([PRE_TEXT[s.pre], s.alg].filter(Boolean).join(' '), s.frame);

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
      expect(own).toHaveLength(1);
      expect(own[0]).toMatchObject({ pair: 0, standard: false, fromTurn: 0 });
      expect(own[0].toTurn).toBe(yours.length - 1);
      expect(own[0].status.kind === 'case' && own[0].status.f2lCase.number).toBe(1);
    }
    expect(tried).toBeGreaterThan(0);

    // U U' in the middle cancels out.
    const withUU = [...shown.slice(0, 2), ...turnsOf("U U'", frame), ...shown.slice(2)];
    const uu = reviewF2l(start, withUU);
    expect(uu).toHaveLength(1);
    expect(uu[0].standard).toBe(true);
    expect(uu[0].toTurn).toBe(withUU.length - 1);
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
        expect(reviews).toHaveLength(1);
        expect(reviews[0].standard).toBe(true);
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
      expect(reviews).toHaveLength(1);
      expect(reviews[0]).toMatchObject({
        pair: stuck.pair,
        status: stuck,
        standard: false,
        fromTurn: 0,
        toTurn: takeOut.length + insert.length - 1,
      });
    }
    expect(checked).toBe(3);
  });

  it('a pair taken out after it went in and put back later is listed twice', () => {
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
      expect(reviews.map((r) => [r.pair, r.fromTurn, r.toTurn, r.standard])).toEqual([
        [first.pair, 0, firstTurns.length - 1, true],
        // Taking the first pair out is part of the second pair's turns.
        [second.pair, firstTurns.length, out.length + secondTurns.length - 1, false],
        [first.pair, out.length + secondTurns.length, all.length - 1, true],
      ]);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('two pairs going in on one turn are both listed, in pair order, with the same turns', () => {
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
        expect(reviews.map((r) => [r.pair, r.fromTurn, r.toTurn])).toEqual(
          pairsOut.map((p) => [p, 0, undo.length - 1]),
        );
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('the cross broken for 6 turns in a row starts over: pairs solved there are not listed', () => {
    const { start, turns, planned } = findSolve(11);
    // After the first pair goes in: F B F B F B and back. The cross is broken for 11 turns in
    // a row, then whole again: a restart with the first pair solved.
    const cut = planned[0].to + 1;
    const scramble = turnsOf("F B F B F B B' F' B' F' B' F'", pairFrame(0));
    const all = [...turns.slice(0, cut), ...scramble, ...turns.slice(cut)];
    const reviews = reviewF2l(start, all);
    // The first pair is listed; after the restart, the first pair is solved at the new starting
    // point, so it is not listed again; the other three are, shifted by the scramble.
    expect(reviews.map((r) => r.pair)).toEqual(planned.map((p) => p.pair));
    expect(reviews[1].fromTurn).toBe(planned[1].from + scramble.length);
    expect(reviews[1].solvedBefore).toEqual([planned[0].pair]);

    // The second pair in, the cross broken for 6 turns and fixed (a restart with two pairs
    // solved), the second pair taken out and put back: it was solved at the starting point, so
    // only the third and fourth pairs follow.
    const cut2 = planned[1].to + 1;
    const pair2 = turns.slice(planned[1].from, cut2);
    const broken = turnsOf('F B F B F B', pairFrame(0));
    const redo = [
      ...turns.slice(0, cut2),
      ...broken,
      ...invertTurns(broken),
      ...invertTurns(pair2),
      ...turns.slice(planned[1].from),
    ];
    const reviews2 = reviewF2l(start, redo);
    expect(reviews2.map((r) => r.pair)).toEqual(planned.map((p) => p.pair));
    // The third pair's turns start at the restart, so they include taking the second pair out
    // and back in (which simplify away: still the standard algorithm).
    expect(reviews2[2].fromTurn).toBe(cut2 + 12);
    expect(reviews2[2].toTurn).toBe(redo.length - 1 - (planned[3].to - planned[3].from + 1));
    expect(reviews2[2].standard).toBe(true);
  });

  it('a short break in the cross does not start over', () => {
    const { start, turns, planned } = findSolve(12);
    const cut = planned[0].to + 1;
    // F B F' B': the cross is broken for 3 turns only, and nothing is put in or taken out.
    const wiggle = turnsOf("F B F' B'", pairFrame(0));
    const all = [...turns.slice(0, cut), ...wiggle, ...turns.slice(cut)];
    const reviews = reviewF2l(start, all);
    expect(reviews.map((r) => r.pair)).toEqual(planned.map((p) => p.pair));
    // The second pair's turns start right after the first pair went in, wiggle included
    // (F B F' B' simplifies to nothing, so it is still the standard algorithm).
    expect(reviews[1].fromTurn).toBe(cut);
    expect(reviews[1].standard).toBe(true);
  });

  it('a pair solved with the cross is not listed; a solve that never does the cross is empty', () => {
    const start = casePosition(0, 1, 0);
    const reviews = reviewF2l(start, shownTurns(recognizePairs(start)![0] as CaseStatus));
    expect(reviews.map((r) => r.pair)).toEqual([0]);
    expect(reviews[0].solvedBefore).toEqual([1, 2, 3]);

    const noCross = applyTurns(SOLVED, turnsOf('F', pairFrame(0)));
    expect(crossDone(noCross)).toBe(false);
    expect(reviewF2l(noCross, turnsOf("R U R' U'", pairFrame(0)))).toEqual([]);
    expect(reviewF2l(start, [])).toEqual([]);
  });

  it('the cross done only partway through: the first starting point is there', () => {
    const start = casePosition(0, 1, 0);
    const shown = shownTurns(recognizePairs(start)![0] as CaseStatus);
    const f = turnsOf('F', pairFrame(0));
    const scrambled = applyTurns(start, f);
    const reviews = reviewF2l(scrambled, [...invertTurns(f), ...shown]);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      pair: 0,
      fromTurn: 1,
      toTurn: shown.length,
      standard: true,
    });
  });
});
