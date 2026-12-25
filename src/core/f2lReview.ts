/**
 * The F2L review of a solve: the pair behind each "Pair n" split, with its case at its starting
 * point, whether your turns were exactly the standard algorithm, and the pair that was shorter to
 * insert there (spec docs/specs/v1.0-solve-review.md). Worked out from the saved turns; nothing
 * new is saved.
 */

import type { CubeState, FaceTurn } from './cube';
import { recognizePairs, type PairStatus } from './f2l';
import { parseAlg, simplifyTurns } from './moves';
import { groupMoves, solveEnds, statesAfter } from './timing';

type CaseStatus = Extract<PairStatus, { kind: 'case' }>;

export interface PairReview {
  pair: number;
  /**
   * The pair at its starting point. 'solved' means it was already home there: it went in together
   * with an earlier pair or the cross, or another pair was taken out and put back.
   */
  status: PairStatus;
  /** The pairs solved at the starting point (for the picture). */
  solvedBefore: number[];
  /** Index in the turns of the first turn after the starting point. */
  fromTurn: number;
  /** Index of the turn that ended the split; before `fromTurn` when the pair took no turns. */
  toTurn: number;
  /** Your turns did exactly the standard path (always false for stuck and solved). */
  standard: boolean;
  /** Its first move is joined to the pair before: the splits table counts it there. */
  joined: boolean;
  /** The standard algorithm's count; null when the pair was stuck or solved. */
  standardMoves: number | null;
  /** The shorter choice at the starting point, with its count; null when there is none. */
  shorter: { status: CaseStatus; moves: number } | null;
  /** Another unsolved pair was a case at the starting point. */
  hadChoice: boolean;
}

const PRE_TEXT = ['', 'U', 'U2', "U'"];

function sameTurns(a: FaceTurn[], b: FaceTurn[]): boolean {
  return (
    a.length === b.length && a.every((t, i) => t.face === b[i].face && t.amount === b[i].amount)
  );
}

/** What the cube reports for a case's standard algorithm, the U turn to make first included. */
function standardTurns({ pre, alg, frame }: CaseStatus): FaceTurn[] {
  const text = [PRE_TEXT[pre], alg].filter(Boolean).join(' ');
  return parseAlg(text, frame).steps.flatMap((step) => step.turns);
}

/** Your turns did exactly the standard path from the starting point, once simplified. */
function isStandard(status: PairStatus, yours: FaceTurn[]): boolean {
  if (status.kind !== 'case') return false;
  return sameTurns(simplifyTurns(yours), simplifyTurns(standardTurns(status)));
}

/** A case's standard algorithm, counted as the splits table counts moves. */
const countStandard = (status: CaseStatus): number => groupMoves(standardTurns(status)).length;

/** The other pairs that were a case, with their counts: the shortest first, ties in pair order. */
function otherChoices(pairs: PairStatus[], pair: number): NonNullable<PairReview['shorter']>[] {
  return pairs
    .filter((p): p is CaseStatus => p.kind === 'case' && p.pair !== pair)
    .map((status) => ({ status, moves: countStandard(status) }))
    .sort((a, b) => a.moves - b.moves);
}

const homePairs = (pairs: PairStatus[]): number[] =>
  pairs.filter((p) => p.kind === 'solved').map((p) => p.pair);

/**
 * The F2L pairs of a solve: entry n is the pair behind the "Pair n" split. Nothing is listed
 * after F2L is first done; fewer than four when the solve stopped before that.
 */
export function reviewF2l(start: CubeState, turns: FaceTurn[]): PairReview[] {
  const states = statesAfter(start, turns);
  const { stages, pairs: pairEnds, moveNumbers } = solveEnds(start, turns, states);
  const crossEnd = stages[0];
  if (crossEnd === null) return [];
  // The cross is done at the end of the cross and of every pair, so the pairs are never null.
  const pairsAt = (turn: number) => recognizePairs(turn < 0 ? start : states[turn])!;

  const reviews: PairReview[] = [];
  /** Where the split before ended: the starting point of the next one. */
  let from = crossEnd;
  for (const to of pairEnds) {
    if (to === null) break;
    const pairs = pairsAt(from);
    const home = homePairs(pairsAt(to)).filter((pair) => !reviews.some((r) => r.pair === pair));
    const pair = home.find((p) => pairs[p].kind !== 'solved') ?? home[0];
    const status = pairs[pair];
    const standardMoves = status.kind === 'case' ? countStandard(status) : null;
    const others = otherChoices(pairs, pair);
    const isShorter =
      others.length > 0 &&
      (status.kind === 'stuck' || (standardMoves !== null && others[0].moves < standardMoves));
    reviews.push({
      pair,
      status,
      solvedBefore: homePairs(pairs),
      fromTurn: from + 1,
      toTurn: to,
      standard: isStandard(status, turns.slice(from + 1, to + 1)),
      joined: from >= 0 && to > from && moveNumbers[from + 1] === moveNumbers[from],
      standardMoves,
      shorter: isShorter ? others[0] : null,
      hadChoice: others.length > 0,
    });
    from = to;
  }
  return reviews;
}
