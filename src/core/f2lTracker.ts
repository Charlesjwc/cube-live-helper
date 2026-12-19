/**
 * Following your turns during F2L: which pair you are inserting, when it is in, and when you
 * have gone your own way (docs/TECH.md section 3.8, spec docs/specs/v0.4-f2l-following.md).
 *
 * Every unsolved pair's algorithm is followed at once, by comparing cube states along each
 * path, so doing another pair than the suggested one simply narrows the candidates to it. The
 * screen shows no progress and no undo turns: the undo is only measured, and when it would need
 * more than 5 turns the helper stops ("off") until any pair is solved.
 *
 * Everything here is immutable: each turn gives a new tracker value.
 */

import { sameState, type CubeState, type FaceTurn } from './cube';
import { recognizePairs, suggestPair, type PairStatus } from './f2l';
import { locate } from './follow';
import { invertTurns, parseAlg, simplifyTurns, type Frame } from './moves';
import { PAIRS, crossDone, f2lDone } from './stages';

/** More undo turns than this and the helper stops guiding until a pair is solved. */
export const F2L_OFF_AFTER_UNDO_TURNS = 5;

export interface Candidate {
  pair: number;
  frame: Frame;
  /** The path text: the U turn to make first (if any), then the algorithm. */
  text: string;
  /** Written steps finished. */
  done: number;
}

export type F2lTracker =
  | { kind: 'idle' }
  | {
      kind: 'ready';
      /** The ready state: the cube state when the pairs were last recognized. */
      state: CubeState;
      pairs: PairStatus[];
      suggested: number | null;
      offPath: FaceTurn[];
    }
  | {
      kind: 'following';
      /** The ready state. */
      state: CubeState;
      pairs: PairStatus[];
      /** Fewest turns first, ties by pair number; candidates[0] is shown. */
      candidates: Candidate[];
      offPath: FaceTurn[];
    }
  | { kind: 'off'; solved: boolean[] }
  | { kind: 'done' };

type Ready = Extract<F2lTracker, { kind: 'ready' }>;
type Following = Extract<F2lTracker, { kind: 'following' }>;

const U_TEXT = ['', 'U', 'U2', "U'"];

function pairSolved(s: CubeState, pair: number): boolean {
  const [c, e] = PAIRS[pair];
  return s.cp[c] === c && s.co[c] === 0 && s.ep[e] === e && s.eo[e] === 0;
}

/** Which pairs are solved in a list of pair statuses. */
const solvedOf = (pairs: PairStatus[]): boolean[] => pairs.map((p) => p.kind === 'solved');

/** The cross is done and a pair that was not solved before is solved now. */
function pairWentIn(solvedBefore: boolean[], after: CubeState): boolean {
  return crossDone(after) && solvedBefore.some((was, pair) => !was && pairSolved(after, pair));
}

/** The tracker for a state seen fresh. */
function recognizeState(s: CubeState | null): F2lTracker {
  if (s === null || !crossDone(s)) return { kind: 'idle' };
  if (f2lDone(s)) return { kind: 'done' };
  const pairs = recognizePairs(s)!;
  return { kind: 'ready', state: s, pairs, suggested: suggestPair(pairs), offPath: [] };
}

/** The candidates at the ready state: every case pair, fewest turns first, ties by pair. */
function candidatesOf(pairs: PairStatus[]): Candidate[] {
  return pairs
    .flatMap((p) => (p.kind === 'case' ? [p] : []))
    .sort((a, b) => a.turns - b.turns || a.pair - b.pair)
    .map((p) => ({
      pair: p.pair,
      frame: p.frame,
      text: [U_TEXT[p.pre], p.alg].filter(Boolean).join(' '),
      done: 0,
    }));
}

const stepsOf = (c: Candidate) => parseAlg(c.text, c.frame).steps;

/** Locate `after` on each candidate's path from its `done`; keep the ones where it is found. */
function narrow(candidates: Candidate[], ready: CubeState, after: CubeState): Candidate[] {
  return candidates.flatMap((c) => {
    const at = locate(c.text, c.frame, ready, c.done, after);
    return at === null ? [] : [{ ...c, done: at.done }];
  });
}

const reachedEnd = (candidates: Candidate[]) => candidates.some((c) => c.done >= stepsOf(c).length);

/** A tracker from scratch (connect, resync, a new solve). */
export function startF2lTracker(state: CubeState | null): F2lTracker {
  return recognizeState(state);
}

/** The tracker after one reported turn. */
export function trackF2lTurn(t: F2lTracker, turn: FaceTurn, after: CubeState): F2lTracker {
  switch (t.kind) {
    case 'idle':
    case 'done':
      return recognizeState(after);
    case 'off':
      return pairWentIn(t.solved, after) || f2lDone(after) ? recognizeState(after) : t;
    case 'ready':
      return fromReady(t, turn, after);
    case 'following':
      return fromFollowing(t, turn, after);
  }
}

/** A candidate with no U turn first whose algorithm starts with `d` or `d'` reported as `turn`. */
function startsWithD(t: Ready, turn: FaceTurn): boolean {
  return candidatesOf(t.pairs).some((c) => {
    const first = c.text.split(' ')[0];
    if (first !== 'd' && first !== "d'") return false;
    const reported = parseAlg(first, c.frame).steps[0].turns[0];
    return reported.face === turn.face && reported.amount === turn.amount;
  });
}

function fromReady(t: Ready, turn: FaceTurn, after: CubeState): F2lTracker {
  // 1. Your U turn before starting: followed live, unless it is the d that starts case 9.
  if (t.offPath.length === 0 && turn.face === 'D' && crossDone(after) && !startsWithD(t, turn)) {
    return recognizeState(after);
  }

  // 2. Starting one or more of the candidates' algorithms.
  if (!sameState(after, t.state)) {
    const found = narrow(candidatesOf(t.pairs), t.state, after);
    if (found.length > 0) {
      if (reachedEnd(found)) return recognizeState(after);
      return { kind: 'following', state: t.state, pairs: t.pairs, candidates: found, offPath: [] };
    }
  }

  // 3. Back to the ready state after off-path turns.
  if (sameState(after, t.state)) return { ...t, offPath: [] };

  // 4. An off-path turn.
  return offPathTurn(t, turn, after);
}

function fromFollowing(t: Following, turn: FaceTurn, after: CubeState): F2lTracker {
  const kept = narrow(t.candidates, t.state, after);
  if (kept.length === 0) return offPathTurn(t, turn, after);
  if (reachedEnd(kept)) return recognizeState(after);
  if (sameState(after, t.state)) {
    return {
      kind: 'ready',
      state: t.state,
      pairs: t.pairs,
      suggested: suggestPair(t.pairs),
      offPath: [],
    };
  }
  return { ...t, candidates: kept, offPath: [] };
}

function offPathTurn(t: Ready | Following, turn: FaceTurn, after: CubeState): F2lTracker {
  const offPath = [...t.offPath, turn];
  const solved = solvedOf(t.pairs);
  if (pairWentIn(solved, after) || f2lDone(after)) return recognizeState(after);
  if (simplifyTurns(invertTurns(offPath)).length > F2L_OFF_AFTER_UNDO_TURNS) {
    return { kind: 'off', solved };
  }
  return { ...t, offPath };
}
