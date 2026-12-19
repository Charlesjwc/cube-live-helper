/**
 * The shortest white cross (docs/TECH.md section 3.9, spec docs/specs/v0.5-cross-search.md).
 *
 * Only the 4 white edges matter for the cross. In our model white is U, so they are the edge
 * pieces 0 UR, 1 UF, 2 UL and 3 UB. For each of them, its slot s (0 to 11) and flip f (0 or 1)
 * make a code `s * 2 + f` from 0 to 23, and the four codes make one index:
 *   code0 + 24 * code1 + 576 * code2 + 13824 * code3.
 * A table with one byte per index holds the exact number of turns to the cross (0 to 8), or -1
 * where the index can't happen (two pieces in one slot). It is built once, by breadth-first
 * search from the solved cross, the first time it is needed.
 *
 * Counting: a half turn is one turn.
 */

import { FACES, SOLVED, applyTurn, type CubeState, type FaceTurn } from './cube';
import { LL_FRAMES, simplifyTurns, userTurnText } from './moves';
import { crossDone } from './stages';

const CODES = 24;
const SIZE = CODES ** 4; // 331,776
const PLACE = [1, CODES, CODES ** 2, CODES ** 3];

/** The 18 turns: faces in our FACES order, amounts 1 to 3. */
const TURNS: readonly FaceTurn[] = FACES.flatMap((face) =>
  ([1, 2, 3] as const).map((amount) => ({ face, amount })),
);

let moveTable: Int8Array[] | null = null; // [turn][code] -> code
let distTable: Int8Array | null = null;

/** Where one edge piece goes under each turn, worked out from applyTurn (no second copy of the turn data). */
function buildMoveTable(): Int8Array[] {
  return TURNS.map((turn) => {
    const row = new Int8Array(CODES);
    for (let code = 0; code < CODES; code++) {
      const slot = code >> 1;
      const flip = code & 1;
      // Piece 0 in `slot` with `flip`; the piece that was there goes to slot 0.
      const ep = [...SOLVED.ep];
      ep[0] = ep[slot];
      ep[slot] = 0;
      const eo = [...SOLVED.eo];
      eo[slot] = flip;
      const after = applyTurn({ ...SOLVED, ep, eo }, turn);
      const to = after.ep.indexOf(0);
      row[code] = to * 2 + after.eo[to];
    }
    return row;
  });
}

function indexOf(state: CubeState): number {
  let index = 0;
  for (let p = 0; p < 4; p++) {
    const slot = state.ep.indexOf(p);
    index += (slot * 2 + state.eo[slot]) * PLACE[p];
  }
  return index;
}

function moveIndex(index: number, turn: number): number {
  const row = moveTable![turn];
  let out = 0;
  for (let p = 0; p < 4; p++) {
    const code = Math.floor(index / PLACE[p]) % CODES;
    out += row[code] * PLACE[p];
  }
  return out;
}

/** Build the table now (the helper controller calls this at start so the first turn doesn't wait). */
export function warmCrossTable(): void {
  if (distTable) return;
  moveTable = buildMoveTable();
  const dist = new Int8Array(SIZE).fill(-1);
  const queue = new Int32Array(SIZE);
  const start = indexOf(SOLVED);
  dist[start] = 0;
  queue[0] = start;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const index = queue[head++];
    const next = dist[index] + 1;
    for (let t = 0; t < TURNS.length; t++) {
      const to = moveIndex(index, t);
      if (dist[to] === -1) {
        dist[to] = next;
        queue[tail++] = to;
      }
    }
  }
  distTable = dist;
}

/** Turns to the white cross, 0 to 8. Builds the table on first use. */
export function crossDistance(state: CubeState): number {
  warmCrossTable();
  return distTable![indexOf(state)];
}

/** For tests: how many positions are at each distance (index = distance). */
export function crossDistanceCounts(): number[] {
  warmCrossTable();
  const counts: number[] = [];
  for (const d of distTable!) if (d >= 0) counts[d] = (counts[d] ?? 0) + 1;
  return counts;
}

/** The solving hold: white down, green front. */
const HOLD = LL_FRAMES[0];

/** Order within the fixed tie-break: your faces R, L, U, D, F, B, and X before X' before X2. */
const FACE_ORDER = ['R', 'L', 'U', 'D', 'F', 'B'];
const AMOUNT_ORDER = { 1: 0, 3: 1, 2: 2 } as const;
const RANK: readonly number[] = TURNS.map((turn) => {
  const yours = userTurnText(turn, HOLD)[0];
  return FACE_ORDER.indexOf(yours) * 3 + AMOUNT_ORDER[turn.amount];
});

/**
 * The shortest cross (as our faces), picked by: the fewest B turns, then the fewest F turns,
 * then the first in the fixed order. [] when the cross is done.
 */
export function bestCross(state: CubeState): FaceTurn[] {
  warmCrossTable();
  const dist = distTable!;
  const startIndex = indexOf(state);
  const length = dist[startIndex];
  if (length <= 0) return [];

  const path = new Int32Array(length);
  let best: Int32Array | null = null;
  let bestB = Infinity;
  let bestF = Infinity;

  const better = (b: number, f: number): boolean => {
    if (b !== bestB) return b < bestB;
    if (f !== bestF) return f < bestF;
    for (let i = 0; i < length; i++) {
      if (RANK[path[i]] !== RANK[best![i]]) return RANK[path[i]] < RANK[best![i]];
    }
    return false;
  };

  // Depth-first over turns that lower the distance by one, never the same face twice in a row.
  const walk = (index: number, depth: number, lastFace: number, b: number, f: number): void => {
    if (depth === length) {
      if (better(b, f)) {
        best = path.slice();
        bestB = b;
        bestF = f;
      }
      return;
    }
    const want = length - depth - 1;
    for (let t = 0; t < TURNS.length; t++) {
      const face = Math.floor(t / 3);
      if (face === lastFace) continue;
      const to = moveIndex(index, t);
      if (dist[to] !== want) continue;
      const turnFace = TURNS[t].face;
      const nb = b + (turnFace === 'B' ? 1 : 0);
      const nf = f + (turnFace === 'F' ? 1 : 0);
      if (nb > bestB || (nb === bestB && nf > bestF)) continue;
      path[depth] = t;
      walk(to, depth + 1, face, nb, nf);
    }
  };
  walk(startIndex, 0, -1, 0, 0);

  return Array.from(best!, (t) => TURNS[t]);
}

/** "D R' F2 D": the turns in the solving hold (white down, green front). */
export function crossText(turns: FaceTurn[]): string {
  return turns.map((t) => userTurnText(t, HOLD)).join(' ');
}

/** The cross part of the helper (spec docs/specs/v0.5-cross-panel.md). */
export type CrossHelper =
  | { kind: 'none' } // no cube, or the cross is done
  | { kind: 'cross'; plan: FaceTurn[] }; // our faces, never empty

export function startCross(state: CubeState | null): CrossHelper {
  if (state === null || crossDone(state)) return { kind: 'none' };
  return { kind: 'cross', plan: bestCross(state) };
}

/** After a turn: keep the rest of the plan if it is still a shortest cross, else bestCross. */
export function trackCrossTurn(h: CrossHelper, turn: FaceTurn, state: CubeState): CrossHelper {
  if (crossDone(state)) return { kind: 'none' };
  if (h.kind === 'cross' && h.plan[0].face === turn.face) {
    const [first, ...rest] = h.plan;
    const left = (((first.amount - turn.amount) % 4) + 4) % 4;
    const candidate =
      left === 0 ? rest : [{ face: first.face, amount: left as 1 | 2 | 3 }, ...rest];
    if (
      candidate.length === crossDistance(state) &&
      crossDone(candidate.reduce(applyTurn, state))
    ) {
      return { kind: 'cross', plan: candidate };
    }
  }
  return startCross(state);
}

/** Your cross compared with the shortest one, for the solve details (spec docs/specs/v0.5-cross-review.md). */
export interface CrossReview {
  /** bestCross of the start. */
  shortest: FaceTurn[];
  /** Your turns up to the cross, simplified. */
  yours: FaceTurn[];
  /** Index in the solve's turns of the turn that finished the cross. */
  crossTurn: number;
}

/** Null when the cross was done at the start or never done. */
export function reviewCross(start: CubeState, turns: FaceTurn[]): CrossReview | null {
  if (crossDone(start)) return null;
  let state = start;
  for (let i = 0; i < turns.length; i++) {
    state = applyTurn(state, turns[i]);
    if (crossDone(state)) {
      return {
        shortest: bestCross(start),
        yours: simplifyTurns(turns.slice(0, i + 1)),
        crossTurn: i,
      };
    }
  }
  return null;
}
