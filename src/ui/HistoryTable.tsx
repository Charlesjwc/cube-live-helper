import { Fragment } from 'react';
import { splitMeans, totalMoves, type SplitMeans } from '../core/stats';
import { STAGES } from '../core/stages';
import { formatResult, formatTime } from '../core/timer';
import { stageTime } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { SolveDetails, rowDate } from './SolveDetails';
import { setExpanded, toggleOpen } from './timerController';
import { useTimer } from './timerStore';

const HELP_REST =
  'Times include +2s. Each split column counts only the solves that reached that stage, and a ' +
  'skip counts as 0. Moves counts only solves with all four splits.';
const HELP_LAST_12 =
  'Your newest 12 solves, minus any DNFs, averaged. It can use fewer than 12. ' + HELP_REST;
const HELP_ALL = 'All your solves, minus any DNFs, averaged. ' + HELP_REST;

const STAGE_HEADERS = { cross: 'Cross', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

/**
 * The expanded history: every solve's stage times side by side, with the mean of the last 12
 * and of all solves pinned at the top. Shown instead of the timer while `expanded` is on.
 */
export function HistoryTable() {
  const expanded = useTimer((s) => s.expanded);
  const solves = useTimer((s) => s.solves);
  const openId = useTimer((s) => s.openId);
  if (!expanded) return null;
  return (
    <section className="panel history-table">
      <div className="buttons">
        <button onClick={() => setExpanded(false)}>Back to timer</button>
      </div>
      <div className="history-table-scroll">
        <table className="splits wide">
          <thead>
            <tr>
              <th>#</th>
              <th>Time</th>
              {STAGES.map((stage) => (
                <th key={stage}>{STAGE_HEADERS[stage]}</th>
              ))}
              <th>Moves</th>
              <th>Date</th>
            </tr>
            <MeanRow label="Mean of last 12" help={HELP_LAST_12} means={splitMeans(solves, 12)} />
            <MeanRow label="Mean of all" help={HELP_ALL} means={splitMeans(solves)} />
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
                      <StageCell key={stage} solve={solve} stage={stage} />
                    ))}
                    <td>{totalMoves(solve.splits) ?? '—'}</td>
                    <td>{rowDate(solve.date)}</td>
                  </tr>
                  {open && (
                    <tr className="details-tr">
                      <td colSpan={8}>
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
  );
}

/** One stage's own time; hovering shows the time so far. */
function StageCell({ solve, stage }: { solve: SavedSolve; stage: (typeof STAGES)[number] }) {
  const split = solve.splits?.[stage] ?? null;
  if (!solve.splits || !split) return <td>—</td>;
  const own = stageTime(solve.splits, stage)!;
  return (
    <td title={`Total so far: ${formatTime(split.at)}`}>
      {own === 0 && split.moves === 0 ? 'skip' : formatTime(own)}
    </td>
  );
}

function MeanRow({ label, help, means }: { label: string; help: string; means: SplitMeans }) {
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
        <td key={stage}>{time(means[stage])}</td>
      ))}
      <td>{means.moves === null ? '—' : means.moves.toFixed(1)}</td>
      <td />
    </tr>
  );
}
