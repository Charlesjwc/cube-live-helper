/**
 * Naming the F2L case of every unsolved pair, saying how to hold the cube and which U turn
 * comes first, and suggesting the pair with the fewest turns. When every unsolved pair is
 * stuck, it picks a short insert that takes a piece out (docs/CUBE_LOGIC.md section 8).
 *
 * Cases are found with a lookup table built from the 41 algorithms themselves: each algorithm,
 * run backwards on a solved cube, gives exactly the position it solves.
 */

import { SOLVED, applyTurn, type CubeState, type FaceTurn } from './cube';
import { F2L_CASES, type F2lCase } from './algorithms';
import { type Auf } from './cases';
import { LL_FRAMES, U_TEXT, invertTurns, parseAlg, turnU, withUFirst, type Frame } from './moves';
import { PAIRS, crossDone, pairHome } from './stages';
import { groupMoves } from './timing';

/** Each pair named by its two colors, in pair order. */
export const PAIR_NAMES: readonly string[] = [
  'green-red',
  'green-orange',
  'blue-orange',
  'blue-red',
];

/** The hold, yellow up, that puts this pair's slot at your front-right. */
export function pairFrame(pair: number): Frame {
  return LL_FRAMES[(pair + 3) % 4];
}

export type PairStatus =
  | { pair: number; kind: 'solved' }
  | { pair: number; kind: 'stuck'; corner: number | null; edge: number | null }
  | {
      pair: number;
      kind: 'case';
      f2lCase: F2lCase;
      frame: Frame;
      pre: Auf;
      alg: string;
      /**
       * The moves of the algorithm with the U turn first, counted as the splits do: a U
       * turn right before a `d` is one move with it, and rotations don't count.
       */
      turns: number;
    };

/** A pair that one of the 41 algorithms puts in. */
export type CaseStatus = Extract<PairStatus, { kind: 'case' }>;

/** A pair with a piece in another pair's slot. */
export type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

interface TableEntry {
  f2lCase: F2lCase;
  /** The rest is as in PairStatus. */
  pre: Auf;
  alg: string;
  turns: number;
}

/** Where a pair's corner and edge are and how they are turned. */
function pairKey(state: CubeState, pair: number): string {
  const [corner, edge] = PAIRS[pair];
  const cornerSlot = state.cp.indexOf(corner);
  const edgeSlot = state.ep.indexOf(edge);
  return `${cornerSlot}:${state.co[cornerSlot]}:${edgeSlot}:${state.eo[edgeSlot]}`;
}

/**
 * Fold the U turns you make first into the algorithm when it starts with a U turn. Returns the
 * U turns still to make first and the algorithm text.
 */
function fold(auf: Auf, alg: string): { pre: Auf; alg: string } {
  const tokens = alg.split(' ').filter(Boolean);
  const first = U_TEXT.findIndex((u) => u !== '' && u === tokens[0]);
  if (auf === 0 || first === -1) return { pre: auf, alg };
  const sum = (auf + first) % 4;
  return { pre: 0, alg: withUFirst(sum, tokens.slice(1).join(' ')) };
}

/** What the cube reports for an algorithm with the U turn first, held in `frame`. */
export function standardTurns(a: { pre: Auf; alg: string; frame: Frame }): FaceTurn[] {
  return parseAlg(withUFirst(a.pre, a.alg), a.frame).steps.flatMap((step) => step.turns);
}

function buildTable(pair: number): Map<string, TableEntry> {
  const frame = pairFrame(pair);
  const table = new Map<string, TableEntry>();
  for (const f2lCase of F2L_CASES) {
    const turns = parseAlg(f2lCase.alg, frame).steps.flatMap((step) => step.turns);
    const start = invertTurns(turns).reduce(applyTurn, SOLVED);
    for (let a = 0; a < 4; a++) {
      const key = pairKey(turnU(start, a), pair);
      if (table.has(key)) continue;
      const { pre, alg } = fold(((4 - a) % 4) as Auf, f2lCase.alg);
      const count = groupMoves(standardTurns({ pre, alg, frame })).length;
      table.set(key, { f2lCase, pre, alg, turns: count });
    }
  }
  return table;
}

/** One lookup table per pair, built once when the module loads. Exported for the tests. */
export const F2L_TABLES: readonly ReadonlyMap<string, TableEntry>[] = [0, 1, 2, 3].map(buildTable);

function pairStatus(state: CubeState, pair: number): PairStatus {
  if (pairHome(state, pair)) return { pair, kind: 'solved' };
  const [corner, edge] = PAIRS[pair];
  const cornerSlot = state.cp.indexOf(corner);
  const edgeSlot = state.ep.indexOf(edge);
  // Corner slots 0 to 3 belong to pairs 0 to 3; edge slots 8 to 11 to pairs 0 to 3.
  const stuckCorner = cornerSlot < 4 && cornerSlot !== corner ? cornerSlot : null;
  const stuckEdge = edgeSlot >= 8 && edgeSlot !== edge ? edgeSlot - 8 : null;
  if (stuckCorner !== null || stuckEdge !== null) {
    return { pair, kind: 'stuck', corner: stuckCorner, edge: stuckEdge };
  }
  const entry = F2L_TABLES[pair].get(pairKey(state, pair));
  if (!entry) throw new Error(`No F2L case for pair ${pair} at ${pairKey(state, pair)}`);
  return { pair, kind: 'case', frame: pairFrame(pair), ...entry };
}

/** The status of each of the 4 pairs, in pair order; null when the cross is not done. */
export function recognizePairs(state: CubeState): PairStatus[] | null {
  if (!crossDone(state)) return null;
  return [0, 1, 2, 3].map((pair) => pairStatus(state, pair));
}

/** The case pair with the fewest turns, ties to the lowest pair; null when there is none. */
export function suggestPair(pairs: PairStatus[]): number | null {
  let best: { pair: number; turns: number } | null = null;
  for (const p of pairs) {
    if (p.kind !== 'case') continue;
    if (best === null || p.turns < best.turns || (p.turns === best.turns && p.pair < best.pair))
      best = { pair: p.pair, turns: p.turns };
  }
  return best?.pair ?? null;
}

/** An insert that takes a stuck piece out of a slot. */
interface Insert {
  /** The slot the insert is done in (pair number); it is at your front-right. */
  slot: number;
  frame: Frame;
  /** The U turn to make first. */
  pre: Auf;
  /** "R U R'", "R U' R'" or "R U2 R'". */
  alg: string;
}

export interface TakeOut extends Insert {
  /** The pair that is suggested afterwards. It is stuck now, with a piece in `slot`. */
  next: number;
}

const TAKE_OUT_ALGS = ["R U R'", "R U' R'", "R U2 R'"] as const;

interface Tried {
  insert: Insert;
  /** Its moves, the U turn first included. */
  moves: number;
  /** The cube and its pairs afterwards. */
  state: CubeState;
  pairs: PairStatus[];
}

/**
 * Every insert in an unsolved slot that keeps the cross and the solved pairs in. They come in the
 * tie-break order (slot, insert, U turn), so the first of equals is the one to show.
 */
function tryInserts(state: CubeState, pairs: PairStatus[]): Tried[] {
  const tried: Tried[] = [];
  for (const { pair: slot, kind } of pairs) {
    if (kind === 'solved') continue;
    const frame = pairFrame(slot);
    for (const alg of TAKE_OUT_ALGS) {
      const { steps } = parseAlg(alg, frame);
      const turns = steps.flatMap((step) => step.turns);
      for (const pre of [0, 1, 2, 3] as const) {
        const after = turns.reduce(applyTurn, turnU(state, pre));
        const pairsAfter = recognizePairs(after);
        if (pairsAfter === null) continue;
        if (pairs.some((p) => p.kind === 'solved' && pairsAfter[p.pair].kind !== 'solved'))
          continue;
        const moves = (pre === 0 ? 0 : 1) + steps.length;
        tried.push({ insert: { slot, frame, pre, alg }, moves, state: after, pairs: pairsAfter });
      }
    }
  }
  return tried;
}

/** The insert to show when no unsolved pair is a case; null when one is, or none works. */
export function takeOut(state: CubeState, pairs: PairStatus[]): TakeOut | null {
  if (pairs.some((p) => p.kind === 'case')) return null;
  let best: { takeOut: TakeOut; insert: number; total: number } | null = null;
  for (const { insert, moves, pairs: after } of tryInserts(state, pairs)) {
    const next = suggestPair(after);
    if (next === null) continue;
    const status = after[next];
    if (status.kind !== 'case') continue;
    const total = moves + status.turns;
    if (best === null || total < best.total || (total === best.total && moves < best.insert)) {
      best = { takeOut: { ...insert, next }, insert: moves, total };
    }
  }
  return best?.takeOut ?? null;
}

/** The standard way to put in a pair that is stuck. */
export interface TakeOutFor {
  /** One insert, or two when the corner and the edge are stuck in different slots. */
  inserts: (Insert & { moves: number })[];
  /** The pair's case after them. */
  status: CaseStatus;
  /** The moves of the inserts and the case together. */
  moves: number;
}

/**
 * The fewest moves that take this pair's pieces out and put it in, also when another pair could be
 * inserted. Two inserts only when no single one works. Null when the pair isn't stuck.
 */
export function takeOutFor(state: CubeState, pair: number): TakeOutFor | null {
  const pairs = recognizePairs(state);
  if (pairs?.[pair].kind !== 'stuck') return null;
  const first = tryInserts(state, pairs);
  return (
    shortestFor(
      pair,
      first.map((one) => [one]),
    ) ??
    shortestFor(
      pair,
      first.flatMap((one) => tryInserts(one.state, one.pairs).map((two) => [one, two])),
    )
  );
}

/** The best of these ways that end with the pair as a case, with takeOut's tie-break. */
function shortestFor(pair: number, ways: Tried[][]): TakeOutFor | null {
  let best: (TakeOutFor & { insertMoves: number }) | null = null;
  for (const way of ways) {
    const status = way.at(-1)!.pairs[pair];
    if (status.kind !== 'case') continue;
    const insertMoves = way.reduce((sum, one) => sum + one.moves, 0);
    const moves = insertMoves + status.turns;
    if (best && (moves > best.moves || (moves === best.moves && insertMoves >= best.insertMoves)))
      continue;
    const inserts = way.map((one) => ({ ...one.insert, moves: one.moves }));
    best = { inserts, status, moves, insertMoves };
  }
  return best && { inserts: best.inserts, status: best.status, moves: best.moves };
}
