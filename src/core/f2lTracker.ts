/**
 * Following your turns during F2L: which pair you are inserting, when it is in, and when you
 * have gone your own way (docs/TECH.md section 3.8, spec docs/specs/v0.4-f2l-following.md).
 *
 * Every unsolved pair's algorithm is followed at once, by comparing cube states along each
 * path, so doing another pair than the suggested one simply narrows the candidates to it. The
 * screen shows no progress and no undo turns: the undo is only measured, and when it would need
 * more than 5 turns the helper stops ("off"). It picks up again when a pair is solved, a stuck
 * piece is taken out, F2L is done, the cross is done again after being broken for 6 or more
 * turns in a row, or (f2lPause) no turns are made for 5 seconds (PAUSE_RESTART_MS in
 * follow.ts): then it starts fresh from the cube as it is, "idle" if the cross is broken.
 *
 * Everything here is immutable: each turn gives a new tracker value.
 */

import { sameState, type CubeState, type FaceTurn } from './cube';
import { recognizePairs, suggestPair, takeOut, type PairStatus, type TakeOut } from './f2l';
import { locate } from './follow';
import { invertTurns, parseAlg, simplifyTurns, type Frame } from './moves';
import { PAIRS, crossDone, f2lDone } from './stages';

/** More undo turns than this and the helper stops guiding until a pair is solved. */
export const F2L_OFF_AFTER_UNDO_TURNS = 5;

/**
 * When off, a cross broken for this many turns in a row and then done again means you
 * scrambled, rebuilt or undid things: the helper starts fresh.
 */
export const F2L_RESTART_AFTER_BROKEN_TURNS = 6;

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
      /** The insert that takes a piece out, when every unsolved pair is stuck. */
      takeOut: TakeOut | null;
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
  | {
      kind: 'off';
      /** The ready state's pairs. */
      pairs: PairStatus[];
      /** Turns in a row since going off with the cross not done. */
      brokenRun: number;
    }
  | { kind: 'done' };

type Ready = Extract<F2lTracker, { kind: 'ready' }>;
type Following = Extract<F2lTracker, { kind: 'following' }>;

const U_TEXT = ['', 'U', 'U2', "U'"];

function pairSolved(s: CubeState, pair: number): boolean {
  const [c, e] = PAIRS[pair];
  return s.cp[c] === c && s.co[c] === 0 && s.ep[e] === e && s.eo[e] === 0;
}

/** The cross is done and a pair that was not solved before is solved now. */
function pairWentIn(before: PairStatus[], after: CubeState): boolean {
  return crossDone(after) && before.some((p) => p.kind !== 'solved' && pairSolved(after, p.pair));
}

/**
 * The cross is done and a pair that was stuck before now has a different status: no longer
 * stuck, or stuck with a different corner or edge slot (a stuck piece was taken out).
 */
function stuckCameOut(before: PairStatus[], after: CubeState): boolean {
  if (!crossDone(after) || !before.some((p) => p.kind === 'stuck')) return false;
  const now = recognizePairs(after)!;
  return before.some((p) => {
    const q = now[p.pair];
    return p.kind === 'stuck' && (q.kind !== 'stuck' || q.corner !== p.corner || q.edge !== p.edge);
  });
}

/** Whether the pairs must be recognized again: a pair went in, a stuck piece came out, or F2L is done. */
const recognizeAgain = (before: PairStatus[], after: CubeState) =>
  pairWentIn(before, after) || stuckCameOut(before, after) || f2lDone(after);

/** The tracker for a state seen fresh. */
function recognizeState(s: CubeState | null): F2lTracker {
  if (s === null || !crossDone(s)) return { kind: 'idle' };
  if (f2lDone(s)) return { kind: 'done' };
  const pairs = recognizePairs(s)!;
  return {
    kind: 'ready',
    state: s,
    pairs,
    suggested: suggestPair(pairs),
    takeOut: takeOut(s, pairs),
    offPath: [],
  };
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
      if (!crossDone(after)) return { ...t, brokenRun: t.brokenRun + 1 };
      if (recognizeAgain(t.pairs, after) || t.brokenRun >= F2L_RESTART_AFTER_BROKEN_TURNS) {
        return recognizeState(after);
      }
      return { ...t, brokenRun: 0 };
    case 'ready':
      return fromReady(t, turn, after);
    case 'following':
      return fromFollowing(t, turn, after);
  }
}

function fromReady(t: Ready, turn: FaceTurn, after: CubeState): F2lTracker {
  // 1. U turns before starting: they add up in any order, so the screen does not change and the
  // first turn that is not a U decides which path you are on (a pair's U turn plus the U and d
  // turns its algorithm starts with). No algorithm is special.
  if (turn.face === 'D' && t.offPath.every((x) => x.face === 'D')) {
    return { ...t, offPath: [...t.offPath, turn] };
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
      takeOut: takeOut(t.state, t.pairs),
      offPath: [],
    };
  }
  return { ...t, candidates: kept, offPath: [] };
}

function offPathTurn(t: Ready | Following, turn: FaceTurn, after: CubeState): F2lTracker {
  const offPath = [...t.offPath, turn];
  // While following, the algorithm itself can lift a stuck piece out of its working slot, so a
  // slip partway through checks only for a pair going in or F2L done.
  const again =
    t.kind === 'ready'
      ? recognizeAgain(t.pairs, after)
      : pairWentIn(t.pairs, after) || f2lDone(after);
  if (again) return recognizeState(after);
  if (simplifyTurns(invertTurns(offPath)).length > F2L_OFF_AFTER_UNDO_TURNS) {
    return { kind: 'off', pairs: t.pairs, brokenRun: 0 };
  }
  return { ...t, offPath };
}

/**
 * The tracker after no turns for PAUSE_RESTART_MS; `state` is the cube state now. From off it
 * starts fresh (idle when the cross is broken); otherwise nothing changes.
 */
export function f2lPause(t: F2lTracker, state: CubeState): F2lTracker {
  if (t.kind === 'off') return recognizeState(state);
  return t;
}
