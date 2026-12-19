/**
 * Following your turns through a last-layer algorithm (docs/TECH.md sections 3.5 and 3.6, spec
 * docs/specs/v0.3-following.md).
 *
 * After each reported turn we compare cube **states**, not turn letters: where the new state is
 * on the algorithm's path (the state after each written step), the helper knows how far you
 * are. Because the same algorithm can be held four ways with yellow on top, it is followed in
 * every hold that fits until your turns show which one you use.
 *
 * Everything here is immutable: each turn gives a new tracker value.
 */

import { sameState, type CubeState, type Face, type FaceTurn } from './cube';
import { ALGORITHMS, type Algorithm, type Step } from './algorithms';
import { LL_FRAMES, invertTurns, parseAlg, simplifyTurns, type AlgStep, type Frame } from './moves';
import { finalAuf, holdAdvice, preAuf, recognize, type Auf, type Recognition } from './cases';
import { f2lDone } from './stages';
import { locate, pathOf } from './follow';

/** More undo turns than this, with no other case in sight, and the helper stops guiding. */
export const OFF_AFTER_UNDO_TURNS = 8;
/** Another case's algorithm is named once this many of its steps are done. */
export const OTHER_CASE_AFTER_STEPS = 3;
/** ...and only after this many of your turns since the last full step of your own path. */
export const OTHER_CASE_AFTER_TURNS = 2;

export interface Wrong {
  /** The turns that take you back to the last state on the path. */
  undo: FaceTurn[];
  /** You are doing this algorithm instead. */
  otherCase: Algorithm | null;
}

/** What one look (one step: OLL edges, OLL corners or PLL) needs to remember. */
export interface Look {
  /** The cube state when the case was recognized, updated by your U turns before you start. */
  readyState: CubeState;
  /** The cube state now. */
  current: CubeState;
  /** How many times a turn took you off the path during this look. */
  wrongTurns: number;
  /** Turns made since the last state on the path (or partway through a step). */
  offPath: FaceTurn[];
  /** Turns made since the last full step of the path (or the ready state); partway counts. */
  sinceStep: number;
}

interface Common {
  /** The hold of the last algorithm you finished while followed, until solved or idle. */
  lastFrame: Frame | null;
}

export type Tracker = Common &
  (
    | { kind: 'idle' }
    | {
        kind: 'ready';
        /** The ready state. */
        state: CubeState;
        rec: Recognition;
        algorithm: Algorithm;
        advice: { frame: Frame; auf: Auf };
        wrong: Wrong | null;
        look: Look;
      }
    | {
        kind: 'following';
        /** The cube state now. */
        state: CubeState;
        rec: Recognition;
        algorithm: Algorithm;
        /** Frames still matching; frames[0] is shown. */
        frames: Frame[];
        /** The algorithm's steps in frames[0]. */
        steps: AlgStep[];
        /** Written steps finished (rotations count as done). */
        done: number;
        wrong: Wrong | null;
        look: Look;
        /** Whether look-frame was already emitted. */
        frameSent: boolean;
      }
    | { kind: 'off'; step: Step; look: Look }
    | { kind: 'aligned'; auf: Auf; frame: Frame | null }
    | { kind: 'solved' }
  );

export type LookEvent =
  | { type: 'look-start'; step: Step; name: string }
  | { type: 'look-frame'; front: Face }
  | { type: 'look-end'; reached: boolean; followed: boolean; wrongTurns: number };

type Result = { tracker: Tracker; events: LookEvent[] };

/**
 * Another algorithm whose path from the ready state has `state` after 3 or more of its turning
 * steps (rotations don't count).
 */
function findOtherCase(algorithm: Algorithm, readyState: CubeState, state: CubeState) {
  for (const other of ALGORITHMS) {
    if (other === algorithm) continue;
    for (const frame of LL_FRAMES) {
      const { steps, path } = pathOf(other.alg, frame, readyState);
      let turning = 0;
      for (let i = 1; i < path.length; i++) {
        if (steps[i - 1].turns.length > 0) turning++;
        if (turning >= OTHER_CASE_AFTER_STEPS && sameState(path[i], state)) return other;
      }
    }
  }
  return null;
}

// ---- recognizing -----------------------------------------------------------------------------

const STEP_ORDER: Record<Step, number> = { 'oll-edges': 0, 'oll-corners': 1, pll: 2 };

/** The tracker for a state seen fresh: idle, solved, aligned or a new look. */
function recognizeState(state: CubeState, lastFrame: Frame | null): Result {
  const rec = recognize(state);
  if (rec === null) return { tracker: { kind: 'idle', lastFrame: null }, events: [] };
  if (rec.step === 'solved') return { tracker: { kind: 'solved', lastFrame: null }, events: [] };
  if (rec.step === 'aligned') {
    return {
      tracker: { kind: 'aligned', auf: finalAuf(state) ?? 0, frame: lastFrame, lastFrame },
      events: [],
    };
  }
  // A case no rule names, or no hold fits: can't happen on a real cube, but never crash.
  const algorithm = ALGORITHMS.find((a) => a.step === rec.step && a.name === rec.name);
  let advice: { frame: Frame; auf: Auf } | null = null;
  try {
    if (algorithm) advice = holdAdvice(state, algorithm, lastFrame);
  } catch {
    advice = null;
  }
  if (!algorithm || !advice) return { tracker: { kind: 'idle', lastFrame: null }, events: [] };
  const tracker: Tracker = {
    kind: 'ready',
    state,
    rec,
    algorithm,
    advice,
    wrong: null,
    look: { readyState: state, current: state, wrongTurns: 0, offPath: [], sinceStep: 0 },
    lastFrame,
  };
  return { tracker, events: [{ type: 'look-start', step: rec.step, name: rec.name }] };
}

/** End a look that was not followed to its end, then recognize the new state. */
function endUnfollowed(step: Step, look: Look, state: CubeState, lastFrame: Frame | null): Result {
  const rec = recognize(state);
  const reached = rec !== null && ('name' in rec ? STEP_ORDER[rec.step] > STEP_ORDER[step] : true);
  const end: LookEvent = {
    type: 'look-end',
    reached,
    followed: false,
    wrongTurns: look.wrongTurns,
  };
  const next = recognizeState(state, lastFrame);
  return { tracker: next.tracker, events: [end, ...next.events] };
}

// ---- the public API --------------------------------------------------------------------------

/** A tracker from scratch (connect, resync), with no known hold. */
export function startTracker(state: CubeState | null): Tracker {
  if (state === null) return { kind: 'idle', lastFrame: null };
  return recognizeState(state, null).tracker;
}

/** The tracker after one reported turn, and the look events it caused. */
export function trackTurn(t: Tracker, turn: FaceTurn, after: CubeState): Result {
  switch (t.kind) {
    case 'idle':
    case 'solved':
      return recognizeState(after, t.lastFrame);
    case 'aligned':
      if (turn.face === 'D' && recognize(after)?.step === 'solved')
        return { tracker: { kind: 'solved', lastFrame: null }, events: [] };
      return recognizeState(after, t.lastFrame);
    case 'off':
      if (recognize(after) === null) {
        return { tracker: { ...t, look: { ...t.look, current: after } }, events: [] };
      }
      return endUnfollowed(t.step, t.look, after, t.lastFrame);
    case 'ready':
      return fromReady(t, turn, after);
    case 'following':
      return fromFollowing(t, turn, after);
  }
}

type Ready = Extract<Tracker, { kind: 'ready' }>;
type Following = Extract<Tracker, { kind: 'following' }>;

function fromReady(t: Ready, turn: FaceTurn, after: CubeState): Result {
  // 1. Your U turn before starting (AUF).
  if (t.wrong === null && turn.face === 'D' && f2lDone(after)) {
    const rec = recognize(after);
    if (rec && 'name' in rec && rec.step === t.rec.step && rec.name === t.rec.name) {
      return {
        tracker: {
          ...t,
          state: after,
          rec,
          advice: holdAdvice(after, t.algorithm, t.lastFrame),
          look: { ...t.look, readyState: after, current: after, offPath: [], sinceStep: 0 },
        },
        events: [],
      };
    }
  }

  // 2. The first turn(s) of the algorithm, in any hold that needs no U turn.
  const candidates = LL_FRAMES.filter((f) => preAuf(t.state, t.algorithm, f) === 0);
  const located = candidates
    .map((frame) => ({ frame, at: locate(t.algorithm.alg, frame, t.state, 0, after) }))
    .filter((x) => x.at !== null && !sameState(after, t.state));
  if (located.length > 0) {
    const frames = located.map((x) => x.frame);
    const following: Following = {
      kind: 'following',
      state: after,
      rec: t.rec,
      algorithm: t.algorithm,
      frames,
      steps: parseAlg(t.algorithm.alg, frames[0]).steps,
      done: located[0].at!.done,
      wrong: null,
      look: {
        ...t.look,
        current: after,
        offPath: [],
        sinceStep: sinceStep(t.look, located[0].at!),
      },
      frameSent: false,
      lastFrame: t.lastFrame,
    };
    return afterOnPath(following, []);
  }

  // Back to the ready state itself: no longer wrong.
  if (sameState(after, t.state)) {
    return {
      tracker: {
        ...t,
        wrong: null,
        look: { ...t.look, current: after, offPath: [], sinceStep: 0 },
      },
      events: [],
    };
  }

  // 3. A wrong turn.
  return wrongTurn(t, turn, after);
}

function fromFollowing(t: Following, turn: FaceTurn, after: CubeState): Result {
  const located = t.frames
    .map((frame) => ({
      frame,
      at: locate(t.algorithm.alg, frame, t.look.readyState, t.done, after),
    }))
    .filter((x) => x.at !== null);
  if (located.length === 0) return wrongTurn(t, turn, after);
  // Undone back to the start: you are ready again (so a U turn now is an AUF).
  if (sameState(after, t.look.readyState)) {
    return {
      tracker: {
        kind: 'ready',
        state: t.look.readyState,
        rec: t.rec,
        algorithm: t.algorithm,
        advice: holdAdvice(t.look.readyState, t.algorithm, t.lastFrame),
        wrong: null,
        look: { ...t.look, current: after, offPath: [], sinceStep: 0 },
        lastFrame: t.lastFrame,
      },
      events: [],
    };
  }
  const frames = located.map((x) => x.frame);
  const next: Following = {
    ...t,
    state: after,
    frames,
    steps: frames[0] === t.frames[0] ? t.steps : parseAlg(t.algorithm.alg, frames[0]).steps,
    done: located[0].at!.done,
    wrong: null,
    look: { ...t.look, current: after, offPath: [], sinceStep: sinceStep(t.look, located[0].at!) },
  };
  return afterOnPath(next, []);
}

/** Emit look-frame when one hold is left, and finish the look at the last step. */
function afterOnPath(t: Following, events: LookEvent[]): Result {
  const out = [...events];
  let tracker = t;
  if (!t.frameSent && t.frames.length === 1) {
    out.push({ type: 'look-frame', front: t.frames[0].F });
    tracker = { ...t, frameSent: true };
  }
  if (tracker.done >= tracker.steps.length) {
    if (!tracker.frameSent) out.push({ type: 'look-frame', front: tracker.frames[0].F });
    out.push({
      type: 'look-end',
      reached: true,
      followed: true,
      wrongTurns: tracker.look.wrongTurns,
    });
    const next = recognizeState(tracker.state, tracker.frames[0]);
    return { tracker: next.tracker, events: [...out, ...next.events] };
  }
  return { tracker, events: out };
}

/** Turns since the last full step after landing on the path: 0, or one more when partway. */
function sinceStep(look: Look, at: { partway: boolean }): number {
  return at.partway ? look.sinceStep + 1 : 0;
}

function wrongTurn(t: Ready | Following, turn: FaceTurn, after: CubeState): Result {
  const offPath = [...t.look.offPath, turn];
  const undo = simplifyTurns(invertTurns(offPath));
  // While wrong, F2L done off the path: you may have finished some other algorithm. Not when
  // the turns since the path come down to your U turns (our D): that is a wrong U to undo.
  // A short slip (undo of OFF_AFTER_UNDO_TURNS turns or fewer) ends the look only at this step or a later one;
  // after a longer detour it ends at any step.
  if (t.wrong && f2lDone(after) && !simplifyTurns(offPath).every((x) => x.face === 'D')) {
    const rec = recognize(after);
    const sameOrLater =
      rec !== null && (!('name' in rec) || STEP_ORDER[rec.step] >= STEP_ORDER[t.algorithm.step]);
    if (undo.length > OFF_AFTER_UNDO_TURNS || sameOrLater) {
      return endUnfollowed(t.algorithm.step, t.look, after, t.lastFrame);
    }
  }
  const look: Look = {
    ...t.look,
    current: after,
    offPath,
    wrongTurns: t.look.wrongTurns + (t.wrong ? 0 : 1),
    sinceStep: t.look.sinceStep + 1,
  };
  // A single slip after correct steps is a plain wrong turn, never another case.
  const otherCase =
    look.sinceStep >= OTHER_CASE_AFTER_TURNS
      ? findOtherCase(t.algorithm, t.look.readyState, after)
      : null;
  if (undo.length > OFF_AFTER_UNDO_TURNS && otherCase === null) {
    return {
      tracker: { kind: 'off', step: t.algorithm.step, look, lastFrame: t.lastFrame },
      events: [],
    };
  }
  const wrong = { undo, otherCase };
  if (t.kind === 'following') return { tracker: { ...t, state: after, wrong, look }, events: [] };
  return { tracker: { ...t, wrong, look }, events: [] };
}

/**
 * The tracker after no turns for PAUSE_RESTART_MS (follow.ts); `state` is the cube state now.
 * From off, the look ends as when F2L comes back and the cube is looked at fresh (usually idle:
 * the last-layer helper is only off with F2L broken). Otherwise nothing changes.
 */
export function pauseTracker(t: Tracker, state: CubeState): Result {
  if (t.kind === 'off') return endUnfollowed(t.step, t.look, state, t.lastFrame);
  return { tracker: t, events: [] };
}
