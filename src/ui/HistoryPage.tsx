import { Fragment, useMemo } from 'react';
import { splitMeans, subSplitMeans, totalMoves, type SplitMeans } from '../core/stats';
import { STAGES, type Stage } from '../core/stages';
import { formatResult, formatTime } from '../core/timer';
import {
  stageTime,
  subStageTime,
  type StageSplit,
  type SubSplits,
  type SubStage,
} from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { SUB_STAGES_OF, SolveDetails, ownTimeText, rowDate } from './SolveDetails';
import { STAGE_NAMES, subSplitsOf } from '../app/solveText';
import { goToPage } from '../app/page';
import { setShowSubSplits, toggleOpen } from '../app/timerController';
import { useTimer } from '../app/timerStore';

const HELP_REST =
  'Times include +2s. Each split column counts only the solves that reached that stage, and a ' +
  'skip counts as 0. Moves counts only solves with all four splits.';
const HELP_LAST_12 =
  'Your newest 12 solves, minus any DNFs, averaged. It can use fewer than 12. ' + HELP_REST;
const HELP_ALL = 'All your solves, minus any DNFs, averaged. ' + HELP_REST;

const HELP_SUB = ' Pairs and OLL steps leave out resynced solves.';

const SUB_HEADERS: Record<SubStage, string> = {
  pair1: 'P1',
  pair2: 'P2',
  pair3: 'P3',
  pair4: 'P4',
  ollEdges: 'Edges',
  ollCorners: 'Corners',
};

/**
 * The History page: every solve's stage times side by side, with the mean of the last 12 and of all
 * solves pinned at the top. A tick box adds a column for each F2L pair and OLL step.
 */
export function HistoryPage() {
  const solves = useTimer((s) => s.solves);
  const openId = useTimer((s) => s.openId);
  const showSub = useTimer((s) => s.showSubSplits);
  // Worked out from every solve's turns: only while the columns are shown, once per loaded list.
  const withSub = useMemo(
    () => (showSub ? solves.map((solve) => ({ ...solve, sub: subSplitsOf(solve) })) : null),
    [showSub, solves],
  );
  const partsOf = (stage: Stage) => (withSub ? SUB_STAGES_OF[stage] : []);
  const helpEnd = withSub ? HELP_SUB : '';
  return (
    <main>
      <section className="panel history-table">
        <div className="buttons">
          <button onClick={() => goToPage('timer')}>Back to timer</button>
          <label className="inline">
            <input
              type="checkbox"
              checked={showSub}
              onChange={(e) => setShowSubSplits(e.target.checked)}
            />
            Show pairs and OLL steps
          </label>
        </div>
        <div className="history-table-scroll">
          <table className="splits wide">
            <thead>
              <tr>
                <th>#</th>
                <th>Time</th>
                {STAGES.map((stage) => (
                  <Fragment key={stage}>
                    <th>{STAGE_NAMES[stage]}</th>
                    {partsOf(stage).map((part) => (
                      <th key={part}>{SUB_HEADERS[part]}</th>
                    ))}
                  </Fragment>
                ))}
                <th>Moves</th>
                <th>Date</th>
              </tr>
              <MeanRow
                label="Mean of last 12"
                help={HELP_LAST_12 + helpEnd}
                means={splitMeans(solves, 12)}
                subMeans={withSub && subSplitMeans(withSub, 12)}
              />
              <MeanRow
                label="Mean of all"
                help={HELP_ALL + helpEnd}
                means={splitMeans(solves)}
                subMeans={withSub && subSplitMeans(withSub)}
              />
            </thead>
            <tbody>
              {solves.map((solve, i) => {
                const number = solves.length - i;
                const open = solve.id === openId;
                return (
                  <Fragment key={solve.id}>
                    <tr
                      className={`solve-tr${open ? ' open' : ''}`}
                      onClick={() => toggleOpen(solve.id!)}
                    >
                      <td>#{number}</td>
                      <td>{formatResult(solve.timeMs, solve.penalty)}</td>
                      {STAGES.map((stage) => (
                        <Fragment key={stage}>
                          <StageCell solve={solve} stage={stage} />
                          {partsOf(stage).map((part) => (
                            <SubStageCell
                              key={part}
                              solve={solve}
                              sub={withSub?.[i].sub ?? null}
                              part={part}
                            />
                          ))}
                        </Fragment>
                      ))}
                      <td>{totalMoves(solve.splits) ?? '—'}</td>
                      <td>{rowDate(solve.date)}</td>
                    </tr>
                    {open && (
                      <tr className="details-tr">
                        <td colSpan={withSub ? 14 : 8}>
                          <SolveDetails solve={solve} number={number} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function StageCell({ solve, stage }: { solve: SavedSolve; stage: Stage }) {
  const { splits } = solve;
  return <TimeCell own={splits && stageTime(splits, stage)} split={splits?.[stage] ?? null} />;
}

function SubStageCell(props: { solve: SavedSolve; sub: SubSplits | null; part: SubStage }) {
  const { solve, sub, part } = props;
  const own = solve.splits && sub && subStageTime(solve.splits, sub, part);
  return <TimeCell own={own} split={sub?.[part] ?? null} />;
}

/** A stage's or part's own time; hovering shows the time so far. */
function TimeCell({ own, split }: { own: number | null; split: StageSplit | null }) {
  const title = split ? `Total so far: ${formatTime(split.at)}` : undefined;
  return <td title={title}>{ownTimeText(own, split)}</td>;
}

function MeanRow(props: {
  label: string;
  help: string;
  means: SplitMeans;
  /** Null when the pairs and OLL steps are not shown. */
  subMeans: Record<SubStage, number | null> | null;
}) {
  const { label, help, means, subMeans } = props;
  const time = (ms: number | null) => (ms === null ? '—' : formatTime(ms));
  return (
    <tr className="mean-row">
      <th>
        {label}{' '}
        <span className="help" tabIndex={0} title={help} aria-label={help}>
          ?
        </span>
      </th>
      <td>{time(means.time)}</td>
      {STAGES.map((stage) => (
        <Fragment key={stage}>
          <td>{time(means[stage])}</td>
          {subMeans &&
            SUB_STAGES_OF[stage].map((part) => <td key={part}>{time(subMeans[part])}</td>)}
        </Fragment>
      ))}
      <td>{means.moves === null ? '—' : means.moves.toFixed(1)}</td>
      <td />
    </tr>
  );
}
