import { Fragment, useMemo, useState } from 'react';
import { crossText } from '../core/cross';
import { STAGES, type Stage } from '../core/stages';
import { formatTime, type Penalty } from '../core/timer';
import {
  stageTime,
  subStageTime,
  type Splits,
  type StageSplit,
  type SubSplits,
  type SubStage,
} from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { AlgLine } from './AlgLine';
import { F2lReview } from './F2lReview';
import { YourMoves } from './YourMoves';
import {
  crossReviewOf,
  inspectionText,
  lastLayerLines,
  solveText,
  subSplitsOf,
  yourCrossMoves,
} from '../app/solveText';
import { changePenalty, removeSolve } from '../app/timerController';

// A solve's details, and small parts the timer page also uses.

const STAGE_ROW_NAMES = { cross: 'Cross (white)', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

/** The parts shown under a stage: the pairs under F2L, the two steps under OLL. */
export const SUB_STAGES_OF: Record<Stage, readonly SubStage[]> = {
  cross: [],
  f2l: ['pair1', 'pair2', 'pair3', 'pair4'],
  oll: ['ollEdges', 'ollCorners'],
  pll: [],
};

const SUB_ROW_NAMES: Record<SubStage, string> = {
  pair1: 'Pair 1',
  pair2: 'Pair 2',
  pair3: 'Pair 3',
  pair4: 'Pair 4',
  ollEdges: 'Edges',
  ollCorners: 'Corners',
};

/** A part's own time as text: "skip" when it took no time and no moves, a dash when not reached. */
export function ownTimeText(own: number | null, split: StageSplit | null): string {
  if (own === null || split === null) return '—';
  return own === 0 && split.moves === 0 ? 'skip' : formatTime(own);
}

/** The splits, with each F2L pair and OLL step under its stage (dashes when `sub` is null). */
export function SplitsTable({ splits, sub }: { splits: Splits | null; sub: SubSplits | null }) {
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
          return (
            <Fragment key={stage}>
              <SplitRow
                name={STAGE_ROW_NAMES[stage]}
                own={splits && stageTime(splits, stage)}
                split={split}
              />
              {SUB_STAGES_OF[stage].map((part) => (
                <SplitRow
                  key={part}
                  className="sub-split"
                  name={SUB_ROW_NAMES[part]}
                  own={splits && sub && subStageTime(splits, sub, part)}
                  split={sub?.[part] ?? null}
                />
              ))}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function SplitRow(props: {
  name: string;
  own: number | null;
  split: StageSplit | null;
  className?: string;
}) {
  const { name, own, split, className } = props;
  return (
    <tr className={className}>
      <td>{name}</td>
      <td>{ownTimeText(own, split)}</td>
      <td>{split ? formatTime(split.at) : '—'}</td>
      <td>{split ? split.moves : '—'}</td>
    </tr>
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

/** Your cross compared with the shortest one. */
function CrossReview({ solve }: { solve: SavedSolve }) {
  const review = useMemo(() => crossReviewOf(solve), [solve]);
  const yours = useMemo(() => yourCrossMoves(solve), [solve]);
  if (!review) return null;
  const { shortest } = review;
  return (
    <div className="cross-review">
      <h4>Cross (white down, green front)</h4>
      <AlgLine
        label={`Shortest (${shortest.length}):`}
        moves={crossText(shortest).split(' ')}
        size={13}
      />
      <YourMoves
        label={`Yours (${yours.length})${yours.length === shortest.length ? ', as short as possible' : ''}:`}
        moves={yours}
      />
    </div>
  );
}

export function SolveDetails({ solve, number }: { solve: SavedSolve; number: number }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const sub = useMemo(() => subSplitsOf(solve), [solve]);
  const current = penaltyLabel(solve.penalty);
  const known = PENALTY_BUTTONS.some((b) => b.label === current);
  return (
    <div className="solve-details">
      <AlgLine className="scramble-small" moves={solve.scramble.split(' ')} size={13} />
      <p className="small">{inspectionText(solve)}</p>
      {solve.splits ? (
        <SplitsTable splits={solve.splits} sub={sub} />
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
