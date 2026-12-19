import { useMemo, useState } from 'react';
import { parseFaceTurn } from '../core/cube';
import { PAIR_NAMES, pairFrame, type PairStatus } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { COLOR_NAMES, userTurnText } from '../core/moves';
import type { SavedSolve } from '../data/solve';
import { F2lPicture } from './F2lView';
import { f2lReviews, reviewTurnCount } from './solveText';

// The F2L part of the solve details (spec docs/specs/v0.4-f2l-review.md): each pair in the
// order it went in, with its case, the standard algorithm and your turns.

type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

const PRE_TEXT = ['', 'U', 'U2', "U'"];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "the edge was in the blue-orange slot": the panel's stuck sentence in the past tense. */
function stuckWhere(p: StuckStatus): string {
  const slot = (pair: number) => `the ${PAIR_NAMES[pair]} slot`;
  if (p.corner !== null && p.edge !== null) {
    return p.corner === p.edge
      ? `the corner and edge were in ${slot(p.corner)}`
      : `the corner was in ${slot(p.corner)} and the edge in ${slot(p.edge)}`;
  }
  if (p.corner !== null) return `the corner was in ${slot(p.corner)}`;
  return `the edge was in ${slot(p.edge!)}`;
}

/** Your turns for the pair, in your notation for the pair's hold. */
function yourTurns(solve: SavedSolve, r: PairReview): string {
  const frame = pairFrame(r.pair);
  return solve.turns
    .slice(r.fromTurn, r.toTurn + 1)
    .map((t) => userTurnText(parseFaceTurn(t.turn)!, frame))
    .join(' ');
}

export function F2lReview({ solve }: { solve: SavedSolve }) {
  const reviews = useMemo(() => f2lReviews(solve), [solve]);
  const [open, setOpen] = useState<number | null>(null);
  if (!reviews) return null;
  return (
    <div className="f2l-review">
      <h4>F2L</h4>
      {reviews.map((r, i) => {
        const name = `${i + 1}. ${capitalize(PAIR_NAMES[r.pair])}`;
        const count = reviewTurnCount(r);
        const turns = (
          <p className="f2l-review-turns">
            Your turns ({count}): {yourTurns(solve, r)}
          </p>
        );
        if (r.status.kind === 'stuck') {
          return (
            <div key={i} className="f2l-review-pair">
              <p className="f2l-review-line">
                {name}: was stuck, {stuckWhere(r.status)}
              </p>
              {turns}
            </div>
          );
        }
        const s = r.status;
        const alg = [PRE_TEXT[s.pre], ...s.alg.split(' ')].filter(Boolean).join(' ');
        return (
          <div key={i} className="f2l-review-pair">
            <button
              className="f2l-review-line f2l-review-case"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {name}: case {s.f2lCase.number}
              {r.standard && ' · standard algorithm'}
            </button>
            <p className="f2l-review-alg">
              Hold {COLOR_NAMES[s.frame.F]} in front: {alg}
            </p>
            {!r.standard && turns}
            {open === i && (
              <div className="f2l-review-picture">
                <F2lPicture
                  pair={r.pair}
                  frame={s.frame}
                  pre={s.pre}
                  alg={s.alg}
                  solvedPairs={r.solvedBefore}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
