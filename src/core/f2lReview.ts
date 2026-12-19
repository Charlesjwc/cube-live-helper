/**
 * The F2L review of a solve: each pair in the order it went in, with its case at its starting
 * point and whether your turns were exactly the standard algorithm (spec
 * docs/specs/v0.4-f2l-review.md). Worked out from the saved turns; nothing new is saved.
 */

import { applyTurn, type CubeState, type FaceTurn } from './cube';
import { recognizePairs, type PairStatus } from './f2l';
import { F2L_RESTART_AFTER_BROKEN_TURNS } from './f2lTracker';
import { pathOf } from './follow';
import { simplifyTurns } from './moves';
import { crossDone } from './stages';

export interface PairReview {
  pair: number;
  /** The pair at its starting point: kind 'case' or 'stuck'. */
  status: Exclude<PairStatus, { kind: 'solved' }>;
  /** The pairs solved at the starting point (for the picture). */
  solvedBefore: number[];
  /** Index in the turns of the first turn after the starting point (may equal toTurn + 1 when no turn). */
  fromTurn: number;
  /** Index of the turn that put the pair in. */
  toTurn: number;
  /** Your turns did exactly the standard path (always false for stuck). */
  standard: boolean;
}

const PRE_TEXT = ['', 'U', 'U2', "U'"];

interface StartingPoint {
  /** Index of the first turn after it. */
  fromTurn: number;
  state: CubeState;
  pairs: PairStatus[];
}

function sameTurns(a: FaceTurn[], b: FaceTurn[]): boolean {
  return (
    a.length === b.length && a.every((t, i) => t.face === b[i].face && t.amount === b[i].amount)
  );
}

/** Your turns did exactly the standard path from the starting point, once simplified. */
function isStandard(status: PairReview['status'], start: CubeState, yours: FaceTurn[]): boolean {
  if (status.kind !== 'case') return false;
  const alg = [PRE_TEXT[status.pre], status.alg].filter(Boolean).join(' ');
  const standard = pathOf(alg, status.frame, start).steps.flatMap((step) => step.turns);
  return sameTurns(simplifyTurns(yours), simplifyTurns(standard));
}

/** The F2L pairs of a solve, in the order they went in. */
export function reviewF2l(start: CubeState, turns: FaceTurn[]): PairReview[] {
  const reviews: PairReview[] = [];
  const startAt = (fromTurn: number, state: CubeState): StartingPoint => ({
    fromTurn,
    state,
    pairs: recognizePairs(state)!,
  });
  let state = start;
  let point: StartingPoint | null = crossDone(state) ? startAt(0, state) : null;
  let brokenRun = 0;

  for (let i = 0; i < turns.length; i++) {
    state = applyTurn(state, turns[i]);
    if (!crossDone(state)) {
      brokenRun++;
      continue;
    }
    if (point === null || brokenRun >= F2L_RESTART_AFTER_BROKEN_TURNS) {
      // The cross is done for the first time, or again after a scramble: start over here.
      point = startAt(i + 1, state);
      brokenRun = 0;
      continue;
    }
    brokenRun = 0;
    const now = recognizePairs(state)!;
    const wentIn = point.pairs.filter((p) => p.kind !== 'solved' && now[p.pair].kind === 'solved');
    if (wentIn.length === 0) continue;
    const solvedBefore = point.pairs.filter((p) => p.kind === 'solved').map((p) => p.pair);
    const yours = turns.slice(point.fromTurn, i + 1);
    for (const p of wentIn) {
      const status = p as PairReview['status'];
      reviews.push({
        pair: p.pair,
        status,
        solvedBefore,
        fromTurn: point.fromTurn,
        toTurn: i,
        standard: isStandard(status, point.state, yours),
      });
    }
    point = { fromTurn: i + 1, state, pairs: now };
  }
  return reviews;
}
