/**
 * The F2L review of a solve: the pair behind each "Pair n" split, with its case at its starting
 * point, whether your turns were exactly the standard algorithm, and the pair that was shorter to
 * insert there. Worked out from the saved turns; nothing new is saved (docs/CUBE_LOGIC.md
 * section 10).
 */

import type { CubeState, FaceTurn } from './cube';
import {
  recognizePairs,
  standardTurns,
  takeOutFor,
  type CaseStatus,
  type PairStatus,
  type TakeOutFor,
} from './f2l';
import { simplifyTurns } from './moves';
import { solveEnds, statesAfter } from './timing';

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
  /** For a stuck pair: how to take it out and put it in. */
  takeOut: TakeOutFor | null;
  /** Your turns did exactly the standard path (always false for solved). */
  standard: boolean;
  /** Its first move is joined to the pair before: the splits table counts it there. */
  joined: boolean;
  /** The standard's count, taking a stuck pair out included; null when the pair was solved. */
  standardMoves: number | null;
  /** The shorter choice at the starting point, with its count; null when there is none. */
  shorter: { status: CaseStatus; moves: number } | null;
  /** Another unsolved pair was a case at the starting point. */
  hadChoice: boolean;
}

function sameTurns(a: FaceTurn[], b: FaceTurn[]): boolean {
  return (
    a.length === b.length && a.every((t, i) => t.face === b[i].face && t.amount === b[i].amount)
  );
}

/** The turns of the standard for a pair: its algorithm, after the inserts when it was stuck. */
function standardPath(status: PairStatus, out: TakeOutFor | null): FaceTurn[] | null {
  if (status.kind === 'case') return standardTurns(status);
  return out && [...out.inserts, out.status].flatMap(standardTurns);
}

/** The other pairs that were a case, with their counts: the shortest first, ties in pair order. */
function otherChoices(pairs: PairStatus[], pair: number): NonNullable<PairReview['shorter']>[] {
  return pairs
    .filter((p): p is CaseStatus => p.kind === 'case' && p.pair !== pair)
    .map((status) => ({ status, moves: status.turns }))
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
  const stateAt = (turn: number) => (turn < 0 ? start : states[turn]);
  const pairsAt = (turn: number) => recognizePairs(stateAt(turn))!;

  const reviews: PairReview[] = [];
  /** Where the split before ended: the starting point of the next one. */
  let from = crossEnd;
  for (const to of pairEnds) {
    if (to === null) break;
    const pairs = pairsAt(from);
    const home = homePairs(pairsAt(to)).filter((pair) => !reviews.some((r) => r.pair === pair));
    const pair = home.find((p) => pairs[p].kind !== 'solved') ?? home[0];
    const status = pairs[pair];
    const out = takeOutFor(stateAt(from), pair);
    const standardMoves = status.kind === 'case' ? status.turns : (out?.moves ?? null);
    const standard = standardPath(status, out);
    const yours = simplifyTurns(turns.slice(from + 1, to + 1));
    const others = otherChoices(pairs, pair);
    const isShorter =
      others.length > 0 && standardMoves !== null && others[0].moves < standardMoves;
    reviews.push({
      pair,
      status,
      solvedBefore: homePairs(pairs),
      fromTurn: from + 1,
      toTurn: to,
      takeOut: out,
      standard: standard !== null && sameTurns(yours, simplifyTurns(standard)),
      joined: from >= 0 && to > from && moveNumbers[from + 1] === moveNumbers[from],
      standardMoves,
      shorter: isShorter ? others[0] : null,
      hadChoice: others.length > 0,
    });
    from = to;
  }
  return reviews;
}
