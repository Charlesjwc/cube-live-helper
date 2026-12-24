/**
 * Naming the F2L case of every unsolved pair, saying how to hold the cube and which U turn
 * comes first, and suggesting the pair with the fewest turns (docs/TECH.md section 3.8, spec
 * docs/specs/v0.4-f2l-recognition.md). When every unsolved pair is stuck, it picks a short insert
 * that takes a piece out (spec docs/specs/v1.0-take-out.md).
 *
 * Cases are found with a lookup table built from the 41 algorithms themselves: each algorithm,
 * run backwards on a solved cube, gives exactly the position it solves.
 */

import { SOLVED, applyTurn, type CubeState } from './cube';
import { F2L_CASES, type F2lCase } from './algorithms';
import { type Auf } from './cases';
import { LL_FRAMES, invertTurns, parseAlg, type Frame } from './moves';
import { PAIRS, crossDone } from './stages';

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
      turns: number;
    };

interface TableEntry {
  f2lCase: F2lCase;
  auf: Auf;
}

/** Where a pair's corner and edge are and how they are turned. */
function pairKey(state: CubeState, pair: number): string {
  const [corner, edge] = PAIRS[pair];
  const cornerSlot = state.cp.indexOf(corner);
  const edgeSlot = state.ep.indexOf(edge);
  return `${cornerSlot}:${state.co[cornerSlot]}:${edgeSlot}:${state.eo[edgeSlot]}`;
}

/** `k` of your U turns, which are our D turns whichever way you hold the cube. */
function uTurns(state: CubeState, k: number): CubeState {
  return k % 4 === 0 ? state : applyTurn(state, { face: 'D', amount: (k % 4) as 1 | 2 | 3 });
}

function buildTable(pair: number): Map<string, TableEntry> {
  const frame = pairFrame(pair);
  const table = new Map<string, TableEntry>();
  for (const f2lCase of F2L_CASES) {
    const turns = parseAlg(f2lCase.alg, frame).steps.flatMap((step) => step.turns);
    const start = invertTurns(turns).reduce(applyTurn, SOLVED);
    for (let a = 0; a < 4; a++) {
      const key = pairKey(uTurns(start, a), pair);
      if (!table.has(key)) table.set(key, { f2lCase, auf: ((4 - a) % 4) as Auf });
    }
  }
  return table;
}

/** One lookup table per pair, built once when the module loads. Exported for the tests. */
export const F2L_TABLES: readonly ReadonlyMap<string, TableEntry>[] = [0, 1, 2, 3].map(buildTable);

const U_AMOUNT: Record<string, number> = { U: 1, U2: 2, "U'": 3 };
const U_TEXT = ['', 'U', 'U2', "U'"];

/**
 * Fold the U turns you make first into the algorithm when it starts with a U turn. Returns the
 * U turns still to make first and the algorithm text.
 */
function fold(auf: Auf, alg: string): { pre: Auf; alg: string } {
  const tokens = alg.split(' ').filter(Boolean);
  const first = U_AMOUNT[tokens[0]];
  if (auf === 0 || first === undefined) return { pre: auf, alg };
  const sum = (auf + first) % 4;
  const rest = tokens.slice(1);
  return { pre: 0, alg: (sum === 0 ? rest : [U_TEXT[sum], ...rest]).join(' ') };
}

function pairStatus(state: CubeState, pair: number): PairStatus {
  const [corner, edge] = PAIRS[pair];
  const cornerSlot = state.cp.indexOf(corner);
  const edgeSlot = state.ep.indexOf(edge);
  if (
    cornerSlot === corner &&
    state.co[cornerSlot] === 0 &&
    edgeSlot === edge &&
    state.eo[edgeSlot] === 0
  ) {
    return { pair, kind: 'solved' };
  }
  // Corner slots 0 to 3 belong to pairs 0 to 3; edge slots 8 to 11 to pairs 0 to 3.
  const stuckCorner = cornerSlot < 4 && cornerSlot !== corner ? cornerSlot : null;
  const stuckEdge = edgeSlot >= 8 && edgeSlot !== edge ? edgeSlot - 8 : null;
  if (stuckCorner !== null || stuckEdge !== null) {
    return { pair, kind: 'stuck', corner: stuckCorner, edge: stuckEdge };
  }
  const entry = F2L_TABLES[pair].get(pairKey(state, pair));
  if (!entry) throw new Error(`No F2L case for pair ${pair} at ${pairKey(state, pair)}`);
  const { pre, alg } = fold(entry.auf, entry.f2lCase.alg);
  // Rotations (x, y, z) turn nothing, so they don't count.
  const turning = alg.split(' ').filter((token) => token !== '' && !/^[xyz]/.test(token));
  const turns = (pre === 0 ? 0 : 1) + turning.length;
  return { pair, kind: 'case', f2lCase: entry.f2lCase, frame: pairFrame(pair), pre, alg, turns };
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

export interface TakeOut {
  /** The slot the insert is done in (pair number); it is at your front-right. */
  slot: number;
  /** The pair that is suggested afterwards. It is stuck now, with a piece in `slot`. */
  next: number;
  frame: Frame;
  /** The U turn to make first. */
  pre: Auf;
  /** "R U R'", "R U' R'" or "R U2 R'". */
  alg: string;
}

const TAKE_OUT_ALGS = ["R U R'", "R U' R'", "R U2 R'"] as const;

/** The insert to show when no unsolved pair is a case; null when one is, or none works. */
export function takeOut(state: CubeState, pairs: PairStatus[]): TakeOut | null {
  if (pairs.some((p) => p.kind === 'case')) return null;
  let best: { takeOut: TakeOut; insert: number; total: number } | null = null;
  // The loops go in the tie-break order (slot, insert, U turn), so the first of equals stays.
  for (const { pair: slot, kind } of pairs) {
    if (kind === 'solved') continue;
    const frame = pairFrame(slot);
    for (const alg of TAKE_OUT_ALGS) {
      const { steps } = parseAlg(alg, frame);
      const turns = steps.flatMap((step) => step.turns);
      for (const pre of [0, 1, 2, 3] as const) {
        const after = recognizePairs(turns.reduce(applyTurn, uTurns(state, pre)));
        if (after === null) continue;
        if (pairs.some((p) => p.kind === 'solved' && after[p.pair].kind !== 'solved')) continue;
        const next = suggestPair(after);
        if (next === null) continue;
        const status = after[next];
        if (status.kind !== 'case') continue;
        const insert = (pre === 0 ? 0 : 1) + steps.length;
        const total = insert + status.turns;
        if (best === null || total < best.total || (total === best.total && insert < best.insert)) {
          best = { takeOut: { slot, next, frame, pre, alg }, insert, total };
        }
      }
    }
  }
  return best?.takeOut ?? null;
}
