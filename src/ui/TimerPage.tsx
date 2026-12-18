import { useEffect, useState } from 'react';
import { averageOf, best } from '../core/stats';
import { STAGES } from '../core/stages';
import { display, formatResult, formatTime, type Penalty } from '../core/timer';
import { stageTime, type Splits } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { CubeView } from './CubeView';
import { session } from './session';
import { inspectionText, solveText } from './solveText';
import { useApp } from './store';
import {
  changePenalty,
  exportSolves,
  makeScramble,
  removeSolve,
  setInspection,
  startTimerController,
  toggleOpen,
} from './timerController';
import { useTimer } from './timerStore';

/** The timer page: scramble, hold-space timer, splits, the live cube and the solve history. */
export function TimerPage() {
  useEffect(() => startTimerController(), []);
  return (
    <main className="timer-page">
      <TopBar />
      <div className="timer-layout">
        <section className="timer-main">
          <ScrambleBox />
          <TimerDigits />
          <div className="panel">
            <SplitsTable splits={useShownSplits()} />
          </div>
          <div className="panel small-cube">
            <CubeView />
            <WaitingForCube />
          </div>
        </section>
        <section className="panel history">
          <History />
        </section>
      </div>
    </main>
  );
}

function TopBar() {
  const { status, statusText, deviceName, battery } = useApp();
  const idle = useTimer((s) => s.timer.type === 'idle');
  const inspection = useTimer((s) => s.inspection);
  const busy = status === 'connecting';
  const live = status === 'connected' || status === 'reconnecting';
  return (
    <header className="top-bar">
      <h1>Cube live helper</h1>
      <span className="connection">
        <span className={`dot dot-${status}`} />
        {statusText}
      </span>
      {!live ? (
        <button disabled={busy} onClick={() => void session.connect()}>
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      ) : (
        <button onClick={() => void session.disconnect()}>Disconnect</button>
      )}
      {status === 'connected' && deviceName && (
        <span className="small">
          {deviceName}
          {battery !== null && ` · battery ${battery}%`}
        </span>
      )}
      <label className="inline">
        <input
          type="checkbox"
          checked={inspection}
          disabled={!idle}
          onChange={(e) => setInspection(e.target.checked)}
        />
        Inspection (15 s)
      </label>
      <a href="#debug">Debug page</a>
    </header>
  );
}

function ScrambleBox() {
  const scramble = useTimer((s) => s.scramble);
  const scrambleError = useTimer((s) => s.scrambleError);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <div className="scramble-box">
      <div className="scramble-text">
        <p className="scramble">{scramble ?? 'Generating scramble…'}</p>
        {scrambleError && <p className="error-line">{scrambleError}</p>}
      </div>
      <button disabled={!idle} onClick={() => void makeScramble()}>
        New scramble
      </button>
    </div>
  );
}

function TimerDigits() {
  const timer = useTimer((s) => s.timer);
  const now = useTimer((s) => s.now);
  const saveError = useTimer((s) => s.saveError);
  const { text, color, call } = display(timer, now);
  return (
    <div className="timer-box">
      <div className={`digits digits-${color}`}>{text}</div>
      <div className="call">{call ?? ' '}</div>
      {saveError && <p className="error-line">{saveError}</p>}
      {timer.type === 'idle' && (
        <p className="small hint">Hold space, let go to start. Space stops. Esc cancels.</p>
      )}
    </div>
  );
}

/** The live splits while a solve runs, otherwise the newest solve's. */
function useShownSplits(): Splits | null {
  const running = useTimer((s) => s.timer.type === 'running');
  const live = useTimer((s) => s.liveSplits);
  const newest = useTimer((s) => s.solves[0]?.splits ?? null);
  return running ? live : newest;
}

const STAGE_ROW_NAMES = { cross: 'Cross (white)', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

function SplitsTable({ splits }: { splits: Splits | null }) {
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

function WaitingForCube() {
  const known = useApp((s) => s.cube !== null);
  return known ? null : <p className="small center">Waiting for the cube…</p>;
}

/** A time for the summary line: "—" when there is none, "DNF" for a DNF average. */
function statText(ms: number | null): string {
  if (ms === null) return '—';
  if (ms === Infinity) return 'DNF';
  return formatTime(ms);
}

function History() {
  const solves = useTimer((s) => s.solves);
  const openId = useTimer((s) => s.openId);
  return (
    <div>
      <h2>History</h2>
      <p className="summary">
        Solves: {solves.length} · Best: {statText(best(solves))} · ao5:{' '}
        {statText(averageOf(solves, 5))} · ao12: {statText(averageOf(solves, 12))}
      </p>
      <ol className="solve-list">
        {solves.map((solve, i) => {
          const number = solves.length - i;
          const open = solve.id === openId;
          return (
            <li key={solve.id} className={open ? 'open' : ''}>
              <button className="solve-row" onClick={() => toggleOpen(solve.id!)}>
                <span className="n">#{number}</span>
                <span className="time">{formatResult(solve.timeMs, solve.penalty)}</span>
                <span className="small">{rowDate(solve.date)}</span>
              </button>
              {open && <SolveDetails solve={solve} number={number} />}
            </li>
          );
        })}
      </ol>
      <div className="buttons">
        <button disabled={solves.length === 0} onClick={exportSolves}>
          Export solves
        </button>
      </div>
    </div>
  );
}

/** "Dec 17, 5:37 PM" */
function rowDate(ms: number): string {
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

function SolveDetails({ solve, number }: { solve: SavedSolve; number: number }) {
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
