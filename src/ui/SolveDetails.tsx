import { useMemo, useState } from 'react';
import { crossText } from '../core/cross';
import { STAGES } from '../core/stages';
import { formatTime, type Penalty } from '../core/timer';
import { stageTime, type Splits } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { F2lReview } from './F2lReview';
import { crossReviewOf, inspectionText, lastLayerLines, solveText } from './solveText';
import { changePenalty, removeSolve } from './timerController';

// Parts shared by the history column and the expanded history table.

const STAGE_ROW_NAMES = { cross: 'Cross (white)', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

export function SplitsTable({ splits }: { splits: Splits | null }) {
  return (
    <table className="splits">
      <thead>
        <tr>
          <th>Stage</th>
          <th>Stage time</th>
          <th>Total</th>
          <th>Moves</th>
        </tr>
      </thead>
      <tbody>
        {STAGES.map((stage) => {
          const split = splits?.[stage] ?? null;
          const own = splits ? stageTime(splits, stage) : null;
          const skip = split !== null && own === 0 && split.moves === 0;
          return (
            <tr key={stage}>
              <td>{STAGE_ROW_NAMES[stage]}</td>
              <td>{skip ? 'skip' : own === null ? '—' : formatTime(own)}</td>
              <td>{split ? formatTime(split.at) : '—'}</td>
              <td>{split ? split.moves : '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** "Dec 17, 5:37 PM" */
export function rowDate(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const PENALTY_BUTTONS: { label: string; penalty: Penalty }[] = [
  { label: 'OK', penalty: { plus2s: 0, dnf: false } },
  { label: '+2', penalty: { plus2s: 1, dnf: false } },
  { label: '+4', penalty: { plus2s: 2, dnf: false } },
  { label: 'DNF', penalty: { plus2s: 0, dnf: true } },
];

function penaltyLabel(p: Penalty): string {
  if (p.dnf) return 'DNF';
  return p.plus2s === 0 ? 'OK' : `+${2 * p.plus2s}`;
}

/** Your cross compared with the shortest one (spec docs/specs/v0.5-cross-review.md). */
function CrossReview({ solve }: { solve: SavedSolve }) {
  const review = useMemo(() => crossReviewOf(solve), [solve]);
  if (!review) return null;
  const { shortest, yours } = review;
  return (
    <div className="cross-review">
      <h4>Cross (white down, green front)</h4>
      <p className="cross-review-turns">
        Shortest ({shortest.length}): {crossText(shortest)}
      </p>
      <p className="cross-review-turns">
        Yours ({yours.length}): {crossText(yours)}
        {yours.length === shortest.length && ' · as short as possible'}
      </p>
    </div>
  );
}

export function SolveDetails({ solve, number }: { solve: SavedSolve; number: number }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const current = penaltyLabel(solve.penalty);
  const known = PENALTY_BUTTONS.some((b) => b.label === current);
  return (
    <div className="solve-details">
      <p className="scramble-small">{solve.scramble}</p>
      <p className="small">{inspectionText(solve)}</p>
      {solve.splits ? (
        <SplitsTable splits={solve.splits} />
      ) : (
        <p className="small">No cube: total time only</p>
      )}
      <CrossReview solve={solve} />
      <F2lReview solve={solve} />
      {lastLayerLines(solve).map((line) => (
        <p key={line} className="last-layer-line">
          {line}
        </p>
      ))}
      {solve.turns.length > 0 && (
        <p className="turns">{solve.turns.map((t) => t.turn).join(' ')}</p>
      )}
      {solve.resynced && <p className="bad small">Resynced: splits may be off</p>}
      <div className="buttons">
        {PENALTY_BUTTONS.map((b) => (
          <button
            key={b.label}
            className={b.label === current ? 'selected' : ''}
            onClick={() => void changePenalty(solve.id!, b.penalty)}
          >
            {b.label}
          </button>
        ))}
        {!known && <span className="selected-text">{current}</span>}
      </div>
      <div className="buttons">
        <button
          onClick={() => {
            void navigator.clipboard.writeText(solveText(solve, number)).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        {!confirming ? (
          <button onClick={() => setConfirming(true)}>Delete</button>
        ) : (
          <span className="confirm">
            Delete this solve? <button onClick={() => void removeSolve(solve.id!)}>Yes</button>{' '}
            <button onClick={() => setConfirming(false)}>No</button>
          </span>
        )}
      </div>
    </div>
  );
}
