import type { Splits, SubSplits, SubStage } from '../../core/timing';
import { SUB_STAGES, subStageTime } from '../../core/timing';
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
  /** The parts of one stage: the pairs, or the OLL steps. */
  parts: readonly SubStage[];
  splits: Splits;
  sub: SubSplits;
  /** While the solve runs: ms since it started. The part you are on counts up. */
  elapsed?: number;
  /** Leaves out the times, not "skip". */
  hideTime?: boolean;
}

/** A thin row with a small box for each part of a stage and its time. */
export function SplitParts({ parts, splits, sub, elapsed, hideTime = false }: Props) {
  /** When the part before this one was done; null when it wasn't. */
  const startOf = (part: SubStage) => {
    if (part === 'pair1') return splits.cross?.at ?? null;
    if (part === 'ollEdges') return splits.f2l?.at ?? null;
    return sub[SUB_STAGES[SUB_STAGES.indexOf(part) - 1]]?.at ?? null;
  };
  const time = (part: SubStage) => {
    if (sub[part]) {
      const own = ownTimeText(part, subStageTime(splits, sub, part), sub[part], false);
      return hideTime && own !== 'skip' ? '' : own;
    }
    if (hideTime) return '';
    if (elapsed === undefined) return '—';
    const start = startOf(part);
    return start === null ? '' : formatTime(elapsed - start);
  };
  return (
    <div className="split-parts">
      {parts.map((part) => (
        <span key={part} className="split-part">
          <span className="split-part-name">{NAMES[part]}</span> {time(part)}
        </span>
      ))}
    </div>
  );
}
