import { useMemo, useState } from 'react';
import { PAIR_NAMES, pairFrame, type PairStatus } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { COLOR_NAMES } from '../core/moves';
import type { SavedSolve } from '../data/solve';
import { F2lPicture } from './F2lView';
import { f2lReviews, inWithCross, standardText, tookNoTurns, yourPairLine } from './solveText';

// The F2L part of the solve details (spec docs/specs/v1.0-solve-review.md): the pair behind each
// Pair row of the splits table, with its case, the standard algorithm, your moves, and the pair
// that was shorter to insert.

type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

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

/** The pair that was shorter to insert at that point, or that yours was the shortest. */
function Choice({ review: { shorter, hadChoice } }: { review: PairReview }) {
  if (shorter) {
    const { status, moves } = shorter;
    return (
      <p className="f2l-review-choice">
        Shorter choice: {PAIR_NAMES[status.pair]}, case {status.f2lCase.number} ({moves}),{' '}
        {COLOR_NAMES[status.frame.F]} in front: {standardText(status)}
      </p>
    );
  }
  return hadChoice ? <p className="f2l-review-choice">Shortest pair to insert here</p> : null;
}

export function F2lReview({ solve }: { solve: SavedSolve }) {
  const reviews = useMemo(() => f2lReviews(solve), [solve]);
  const [open, setOpen] = useState<number | null>(null);
  if (!reviews) return null;
  return (
    <div className="f2l-review">
      <h4>F2L</h4>
      {reviews.map((r, i) => (
        <PairEntry
          key={r.pair}
          solve={solve}
          reviews={reviews}
          index={i}
          open={open === i}
          onToggle={() => setOpen(open === i ? null : i)}
        />
      ))}
    </div>
  );
}

function PairEntry(props: {
  solve: SavedSolve;
  reviews: PairReview[];
  index: number;
  /** Whether the picture is shown. */
  open: boolean;
  onToggle: () => void;
}) {
  const { solve, reviews, index, open, onToggle } = props;
  const r = reviews[index];
  const s = r.status;
  const name = `Pair ${index + 1}: ${PAIR_NAMES[r.pair]}`;
  if (tookNoTurns(r)) {
    return (
      <div className="f2l-review-pair">
        <p className="f2l-review-line">
          {name},{' '}
          {inWithCross(reviews, index)
            ? 'already in when the cross was done'
            : 'went in together with the pair above'}
        </p>
      </div>
    );
  }
  const yours = <p className="f2l-review-turns">{yourPairLine(solve, r)}</p>;
  if (s.kind === 'solved') {
    return (
      <div className="f2l-review-pair">
        <p className="f2l-review-line">{name}, went in earlier</p>
        {yours}
      </div>
    );
  }
  return (
    <div className="f2l-review-pair">
      {s.kind === 'stuck' ? (
        <p className="f2l-review-line">
          {name} was stuck, {stuckWhere(s)}
        </p>
      ) : (
        <button className="f2l-review-line f2l-review-case" aria-expanded={open} onClick={onToggle}>
          {name}, case {s.f2lCase.number}
          {r.standard && ' · standard algorithm'}
        </button>
      )}
      <p>Hold {COLOR_NAMES[pairFrame(r.pair).F]} in front</p>
      {s.kind === 'case' && (
        <p className="f2l-review-alg">
          Standard ({r.standardMoves}): {standardText(s)}
        </p>
      )}
      {yours}
      <Choice review={r} />
      {open && s.kind === 'case' && (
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
}
