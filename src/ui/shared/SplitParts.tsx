import type { TimedTry, TimedPart } from '../../core/timedTries';
import type { SubStage } from '../../core/timing';
import { formatTime } from '../../core/timer';
import { ownTimeText } from '../../app/solveText';

const NAMES: Record<SubStage, string> = {
  pair1: '1',
  pair2: '2',
  pair3: '3',
  pair4: '4',
  ollEdges: 'Edges',
  ollCorners: 'Corners',
};

interface Props {
  /** The pairs or the OLL steps of this try. */
  of: TimedTry;
  /** While the solve runs: ms since it started. The part you are on counts up. */
  elapsed?: number;
  /** Leaves out the times, not "skip". */
  hideTime?: boolean;
}

/** A thin row with a small box for each part of a try and its time. */
export function SplitParts({ of, elapsed, hideTime = false }: Props) {
  // One or two pairs of an F2L done again: a number alone would say too little.
  const pairs = of.stage === 'f2l' && of.parts.length <= 2 ? 'Pair ' : '';
  const time = ({ part, start, end, moves }: TimedPart) => {
    if (start !== null && end !== null) {
      const own = ownTimeText(part, end - start, { at: end, moves }, false);
      return hideTime && own !== 'skip' ? '' : own;
    }
    if (elapsed === undefined) return '—';
    return start === null || hideTime ? '' : formatTime(elapsed - start);
  };
  return (
    <div className="split-parts">
      {of.parts.map((p) => (
        <span key={p.part} className="split-part">
          <span className="split-part-name">
            {pairs}
            {NAMES[p.part]}
          </span>{' '}
          <span className={p.failed ? 'mistake-text' : undefined}>{time(p)}</span>
        </span>
      ))}
    </div>
  );
}
