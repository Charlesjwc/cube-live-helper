import { useMemo } from 'react';
import { goToPage, goToSolve } from '../../app/page';
import { STAGE_NAMES, rowDate, tryTimeText, tryTurnsText } from '../../app/solveText';
import { triesOf } from '../../app/solveFacts';
import { useTimer } from '../../app/timerStore';
import { averageOf, best } from '../../core/stats';
import { formatResult, formatTime } from '../../core/timer';
import { stagesLeft, type TimedTry } from '../../core/timedTries';
import type { SavedSolve } from '../../data/solve';
import { SplitParts } from '../shared/SplitParts';

/** The right side of the timer page: how the last solve went, and the newest solves. */
export function RecentSolves() {
  const solves = useTimer((s) => s.solves);
  // Nothing leaves the page while space is held.
  const idle = useTimer((s) => s.timer.type === 'idle');
  if (solves.length === 0) {
    return (
      <aside className="timer-side">
        <section className="card">Your solves appear here.</section>
      </aside>
    );
  }
  return (
    <aside className="timer-side">
      <LastSolve solve={solves[0]} idle={idle} />
      <section className="card recent-solves">
        <div className="card-head">
          <h2>Recent solves</h2>
          <button disabled={!idle} onClick={() => goToPage('history')}>
            All {solves.length < 100 ? solves.length : '99+'}
          </button>
        </div>
        <dl className="averages">
          <Average name="Best" ms={best(solves)} />
          <Average name="ao5" ms={averageOf(solves, 5)} />
          <Average name="ao12" ms={averageOf(solves, 12)} />
        </dl>
        <ol className="solve-list">
          {solves.slice(0, 3).map((solve, i) => (
            <li key={solve.id}>
              <button className="solve-row" disabled={!idle} onClick={() => goToSolve(solve.id!)}>
                <span className="n">#{solves.length - i}</span>
                <span className="time">{formatResult(solve.timeMs, solve.penalty)}</span>
                <span className="date">{rowDate(solve.date)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

/** A time under its name: "—" when there is none, "DNF" for a DNF average. */
function Average({ name, ms }: { name: string; ms: number | null }) {
  let text = '—';
  if (ms !== null) text = ms === Infinity ? 'DNF' : formatTime(ms);
  return (
    <div>
      <dt>{name}</dt>
      <dd>{text}</dd>
    </div>
  );
}

function LastSolve({ solve, idle }: { solve: SavedSolve; idle: boolean }) {
  const tries = useMemo(() => triesOf(solve), [solve]);
  return (
    <section className="card last-solve">
      <div className="card-head">
        <h2>Last solve</h2>
        <button disabled={!idle} onClick={() => goToSolve(solve.id!)}>
          Review
        </button>
      </div>
      {tries ? <TryBars tries={tries} /> : <p>No cube: total time only</p>}
    </section>
  );
}

/**
 * Each try with a bar, its time and its turns; a PLL skip with its last U turn. A mistake has that word
 * and no bar. The longest bar is the slowest of the others.
 */
function TryBars({ tries }: { tries: TimedTry[] }) {
  const ownTime = (t: TimedTry) => (t.end === null || t.mistake ? 0 : t.end - t.start);
  const slowest = Math.max(1, ...tries.map(ownTime));
  return (
    <div className="stage-rows">
      {tries.map((t, i) => (
        <div key={i} className="stage-row">
          <div className="stage-bar-box">
            <strong>{STAGE_NAMES[t.stage]}</strong>
            {t.mistake ? (
              <strong className="mistake-text">mistake</strong>
            ) : (
              <span>
                <span className="stage-bar" style={{ width: `${(ownTime(t) / slowest) * 100}%` }} />
              </span>
            )}
            <strong className="stage-row-time">{tryTimeText(t)}</strong>
            <span className="stage-turns">{tryTurnsText(t)}</span>
          </div>
          {/* Also when the step wasn't finished, for the parts that were. */}
          {t.parts.some((part) => part.end !== null) && <SplitParts of={t} />}
        </div>
      ))}
      {stagesLeft(tries).map((stage) => (
        <div key={stage} className="stage-row">
          <div className="stage-bar-box">
            <strong>{STAGE_NAMES[stage]}</strong>
            <span />
            <strong className="stage-row-time">—</strong>
          </div>
        </div>
      ))}
    </div>
  );
}
