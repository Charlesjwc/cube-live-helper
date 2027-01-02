import { PAIR_NAMES, pairFrame } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { withUFirst } from '../core/moves';
import { SUB_STAGES_OF, statesAfter, subStageTime } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { caseAbout, caseName, stuckWhere } from './f2lText';
import {
  f2lReviews,
  inWithCross,
  savedStartAndTurns,
  subSplitsOf,
  tookNoTurns,
  yourPairMoves,
} from './solveFacts';
import { ownTimeText, standardText } from './solveText';
import { plural, turnsText } from './words';
import { PART_NAMES, extraMark, inFront, type ReviewPicture, type ReviewStep } from './reviewMain';

/** The F2L pairs on the solve page. */

/** "Pair 1, green-red": the pair that went in as number `index`. */
export const pairName = (index: number, review: PairReview): string =>
  `${PART_NAMES[SUB_STAGES_OF.f2l[index]]}, ${PAIR_NAMES[review.pair]}`;

export function pairSteps(solve: SavedSolve): ReviewStep[] {
  const reviews = f2lReviews(solve);
  const saved = savedStartAndTurns(solve);
  if (!reviews || !saved) return [];
  const states = statesAfter(saved.start, saved.turns);
  const sub = subSplitsOf(solve);
  return reviews.map((review, i) => {
    const part = SUB_STAGES_OF.f2l[i];
    const state = review.fromTurn === 0 ? saved.start : states[review.fromTurn - 1];
    const name = pairName(i, review);
    const step: ReviewStep = {
      name,
      stage: 'f2l',
      row: PART_NAMES[part],
      main: false,
      time: sub ? ownTimeText(part, subStageTime(solve.splits!, sub, part), sub[part], false) : '',
      marks: [],
      title: name,
      about: '',
      picture: {
        state,
        frame: pairFrame(review.pair),
        pairs: [...review.solvedBefore, review.pair],
      },
      lines: [],
      verdict: '',
    };
    if (tookNoTurns(review)) {
      const withCross = inWithCross(reviews, i);
      return {
        ...step,
        caseName: 'Skip',
        verdict: withCross
          ? 'Already in when the cross was done'
          : 'Went in together with the pair before',
      };
    }
    return { ...step, ...pairDetails(solve, review, step.picture!) };
  });
}

/** What is said about a pair you put in with turns of its own. */
function pairDetails(
  solve: SavedSolve,
  review: PairReview,
  picture: ReviewPicture,
): Partial<ReviewStep> {
  const { status, takeOut, standardMoves, shorter, hadChoice, joined } = review;
  const moves = yourPairMoves(solve, review);
  // A joined move is not in the splits' count, but it counts when comparing with the standard.
  const count = joined
    ? `${turnsText(moves.length - 1)}, plus 1 joined to the pair before`
    : turnsText(moves.length);
  const yours = { label: `Yours, ${count}`, moves };
  if (status.kind === 'solved') return { lines: [yours], verdict: 'Went in earlier' };

  const extra = moves.length - standardMoves!;
  const compared: Partial<ReviewStep> = {
    marks: extraMark(extra),
    verdict: pairVerdict(extra, review.standard),
    extra: shorter
      ? {
          label:
            `A shorter pair to insert: ${PAIR_NAMES[shorter.status.pair]}, ` +
            `case ${shorter.status.f2lCase.number}, ${turnsText(shorter.moves)}, ` +
            inFront(shorter.status.frame),
          moves: standardText(shorter.status).split(' '),
        }
      : undefined,
    note: !shorter && hadChoice ? 'The shortest pair to insert here' : undefined,
  };
  if (status.kind === 'case') {
    const standard = {
      label: `Standard, ${turnsText(standardMoves!)}`,
      moves: standardText(status).split(' '),
    };
    return {
      ...compared,
      caseName: caseName(status),
      about: caseAbout(status),
      lines: [standard, yours],
    };
  }

  const { inserts, status: then } = takeOut!;
  const pieces = inserts.length === 1 ? ['it'] : ['the first piece', 'the second piece'];
  return {
    ...compared,
    marks: [{ text: 'Stuck', wrong: false }, ...compared.marks!],
    about: `Was stuck: ${stuckWhere(status, 'past')}`,
    // The cube before the first insert, held as for that insert.
    picture: { ...picture, frame: inserts[0].frame },
    lines: [
      ...inserts.map((insert, i) => ({
        label: `Standard: take ${pieces[i]} out, ${turnsText(insert.moves)}, ${inFront(insert.frame)}`,
        moves: withUFirst(insert.pre, insert.alg).split(' '),
      })),
      {
        label: `Standard: then case ${then.f2lCase.number}, ${turnsText(then.turns)}, ${inFront(then.frame)}`,
        moves: standardText(then).split(' '),
      },
      { ...yours, label: `${yours.label}, ${inFront(pairFrame(review.pair))}` },
    ],
  };
}

function pairVerdict(extra: number, standard: boolean): string {
  if (extra > 0) return `Your way takes ${plural(extra, 'extra turn')}`;
  // Done as the standard can be one move lower, when a U turn and the d after it cancel out.
  if (standard) return 'Same as the standard';
  return extra === 0 ? 'As short as the standard' : 'Shorter than the standard';
}
