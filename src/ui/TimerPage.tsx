import { useEffect, useMemo, useRef } from 'react';
import { averageOf, best } from '../core/stats';
import { display, formatResult, formatTime } from '../core/timer';
import type { Splits, SubSplits } from '../core/timing';
import { CubeView } from './CubeView';
import { HistoryTable } from './HistoryTable';
import { setHelper, startHelperController } from '../app/helperController';
import { useHelper } from '../app/helperStore';
import { HelperPanel } from './HelperPanel';
import { session } from '../app/session';
import { SolveDetails, SplitsTable, rowDate } from './SolveDetails';
import { subSplitsOf } from '../app/solveText';
import { useApp } from '../app/store';
import {
  exportSolves,
  importFile,
  makeScramble,
  setExpanded,
  setInspection,
  startTimerController,
  toggleOpen,
} from '../app/timerController';
import { useTimer } from '../app/timerStore';

/** The timer page: scramble, hold-space timer, splits, the live cube and the solve history. */
export function TimerPage() {
  useEffect(() => startTimerController(), []);
  useEffect(() => startHelperController(), []);
  const expanded = useTimer((s) => s.expanded);
  const helper = useHelper((s) => s.on);
  return (
    <main className="timer-page">
      <TopBar />
      <HistoryTable />
      <div className="timer-layout" hidden={expanded}>
        <section className="timer-main">
          <ScrambleBox />
          <TimerDigits />
          {helper && <HelperPanel />}
          <div className="panel">
            <SplitsTable {...useShownSplits()} />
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
  const helper = useHelper((s) => s.on);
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
      <label className="inline">
        <input type="checkbox" checked={helper} onChange={(e) => setHelper(e.target.checked)} />
        Helper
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
function useShownSplits(): { splits: Splits | null; sub: SubSplits | null } {
  const running = useTimer((s) => s.timer.type === 'running');
  const live = useTimer((s) => s.liveSplits);
  const liveSub = useTimer((s) => s.liveSubSplits);
  const newest = useTimer((s) => s.solves[0] ?? null);
  const newestSub = useMemo(() => (newest ? subSplitsOf(newest) : null), [newest]);
  if (running) return { splits: live, sub: liveSub };
  return { splits: newest?.splits ?? null, sub: newestSub };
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

/** Opens the browser's file picker, through a hidden file input. */
function ImportButton() {
  const idle = useTimer((s) => s.timer.type === 'idle');
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button disabled={!idle} onClick={() => input.current?.click()}>
        Import solves
      </button>
      <input
        ref={input}
        type="file"
        accept=".json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so the same file can be picked again.
          e.target.value = '';
          if (file) void importFile(file);
        }}
      />
    </>
  );
}

function History() {
  const importMessage = useTimer((s) => s.importMessage);
  const solves = useTimer((s) => s.solves);
  const openId = useTimer((s) => s.openId);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <div>
      <div className="history-head">
        <h2>History</h2>
        <button disabled={!idle} onClick={() => setExpanded(true)}>
          Expand
        </button>
      </div>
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
        <ImportButton />
      </div>
      {importMessage && (
        <p className={importMessage.error ? 'error-line' : 'small'}>{importMessage.text}</p>
      )}
    </div>
  );
}
