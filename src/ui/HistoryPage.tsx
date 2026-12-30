import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { STAGE_NAMES, SUB_STAGES_OF, ownTimeText, rowDate, subSplitsOf } from '../app/solveText';
import { goToSolve, solveLink } from '../app/page';
import { setShowSubSplits } from '../app/timerController';
import { useTimer } from '../app/timerStore';
import { ExportButton, ImportButton, ImportMessage } from './SolveFiles';

const HELP_REST =
  'Times include +2s. Each split column counts only the solves that reached that stage, and a ' +
  'skip counts as 0.';
const HELP_MOVES = ' Moves counts only solves with all four splits.';
const HELP_LAST_12 =
  'Your newest 12 solves, minus any DNFs, averaged. It can use fewer than 12. ' + HELP_REST;
const HELP_ALL = 'All your solves, minus any DNFs, averaged. ' + HELP_REST;

const HELP_SUB = ' Pairs and OLL steps leave out resynced solves.';

/** Rows drawn at first, and added each time you scroll near the end: drawing thousands is slow. */
const ROWS = 100;
/** How close to the end, in pixels, adds the next rows. */
const NEAR_END = 1500;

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
 * solves pinned at the top. A button adds a column for each F2L pair and OLL step. A
 * click on a solve opens its page.
 */
export function HistoryPage() {
  const solves = useTimer((s) => s.solves);
  const showSub = useTimer((s) => s.showSubSplits);
  const detailed = useTimer((s) => s.detailed);
  // Worked out from every solve's turns: only while the columns are shown, once per loaded list.
  const withSub = useMemo(
    () => (showSub ? solves.map((solve) => ({ ...solve, sub: subSplitsOf(solve) })) : null),
    [showSub, solves],
  );
  const { rows, addRows, box } = useRowsAsYouScroll(solves.length);
  const partsOf = (stage: Stage) => (withSub ? SUB_STAGES_OF[stage] : []);
  const helpEnd = (detailed ? HELP_MOVES : '') + (withSub ? HELP_SUB : '');
  return (
    <main className="history-page">
      <div className="history-top">
        <h2 className="page-title">History</h2>
        <button
          className={showSub ? 'selected' : ''}
          aria-pressed={showSub}
          onClick={() => setShowSubSplits(!showSub)}
        >
          Pairs and OLL steps
        </button>
        <span className="history-files">
          <ExportButton name="Export" />
          <ImportButton name="Import" />
        </span>
      </div>
      <ImportMessage />
      <section className="card history-table">
        <div className="history-table-scroll" ref={box} onScroll={addRows}>
          <table className="history-solves">
            <thead>
              <tr>
                <th>#</th>
                <th>Time</th>
                {STAGES.map((stage) => (
                  <Fragment key={stage}>
                    <th className="stage-cell">{STAGE_NAMES[stage]}</th>
                    {partsOf(stage).map((part) => (
                      <th key={part} className="part-cell">
                        {SUB_HEADERS[part]}
                      </th>
                    ))}
                  </Fragment>
                ))}
                {detailed && <th>Moves</th>}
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
              {solves.slice(0, rows).map((solve, i) => (
                <tr key={solve.id} className="solve-tr" onClick={() => goToSolve(solve.id!)}>
                  <td>
                    {/* A link too, for the keyboard and for opening it in a new tab. */}
                    <a href={solveLink(solve.id!)} onClick={(e) => e.stopPropagation()}>
                      #{solves.length - i}
                    </a>
                  </td>
                  <td className="solve-tr-time">{formatResult(solve.timeMs, solve.penalty)}</td>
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
                  {detailed && <td>{totalMoves(solve.splits) ?? '—'}</td>}
                  <td>{rowDate(solve.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

/**
 * How many rows to draw: more as you scroll down. Coming back from a solve's page, you are where
 * you left; otherwise at the top.
 */
function useRowsAsYouScroll(count: number) {
  const box = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const { returnToPlace, historyPlace } = useTimer.getState();
    return returnToPlace ? historyPlace : { rows: 0, top: 0 };
  });
  const [rows, setRows] = useState(Math.max(ROWS, start.rows));
  const drawn = useRef(rows);
  useLayoutEffect(() => {
    const el = box.current!;
    el.scrollTop = start.top;
    return () => {
      const historyPlace = { rows: drawn.current, top: el.scrollTop };
      useTimer.setState({ historyPlace, returnToPlace: false });
    };
  }, [start]);
  const addRows = () => {
    const el = box.current!;
    if (el.scrollHeight - el.scrollTop - el.clientHeight > NEAR_END) return;
    if (drawn.current >= count) return;
    drawn.current += ROWS;
    setRows(drawn.current);
  };
  // Also when nothing can be scrolled yet, in a very tall or zoomed-out window.
  useLayoutEffect(addRows, [rows, count]);
  useEffect(() => {
    window.addEventListener('resize', addRows);
    return () => window.removeEventListener('resize', addRows);
  });
  return { rows, addRows, box };
}

function StageCell({ solve, stage }: { solve: SavedSolve; stage: Stage }) {
  const { splits } = solve;
  return (
    <TimeCell
      className="stage-cell"
      own={splits && stageTime(splits, stage)}
      split={splits?.[stage] ?? null}
    />
  );
}

function SubStageCell(props: { solve: SavedSolve; sub: SubSplits | null; part: SubStage }) {
  const { solve, sub, part } = props;
  const own = solve.splits && sub && subStageTime(solve.splits, sub, part);
  return <TimeCell className="part-cell" own={own} split={sub?.[part] ?? null} />;
}

/** A stage's or part's own time; hovering shows the time so far. */
function TimeCell(props: { className: string; own: number | null; split: StageSplit | null }) {
  const { className, own, split } = props;
  const title = split ? `Total so far: ${formatTime(split.at)}` : undefined;
  return (
    <td className={className} title={title}>
      {ownTimeText(own, split)}
    </td>
  );
}

function MeanRow(props: {
  label: string;
  help: string;
  means: SplitMeans;
  /** Null when the pairs and OLL steps are not shown. */
  subMeans: Record<SubStage, number | null> | null;
}) {
  const { label, help, means, subMeans } = props;
  const detailed = useTimer((s) => s.detailed);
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
          <td className="stage-cell">{time(means[stage])}</td>
          {subMeans &&
            SUB_STAGES_OF[stage].map((part) => (
              <td key={part} className="part-cell">
                {time(subMeans[part])}
              </td>
            ))}
        </Fragment>
      ))}
      {detailed && <td>{means.moves === null ? '—' : means.moves.toFixed(1)}</td>}
      <td />
    </tr>
  );
}
