import { useMemo } from 'react';
import { averageOf, best } from '../core/stats';
import { display, formatResult, formatTime } from '../core/timer';
import type { Splits, SubSplits } from '../core/timing';
import { AlgLine } from './AlgLine';
import { CubeView } from './CubeView';
import { setHelper } from '../app/helperController';
import { useHelper } from '../app/helperStore';
import { CurrentStep, useCubeHere } from './CurrentStep';
import { goToPage } from '../app/page';
import { ExportButton, ImportButton, ImportMessage } from './SolveFiles';
import { PracticeScreen, SolveScreen } from './SolveScreen';
import { SolveDetails, SplitsTable, rowDate } from './SolveDetails';
import { subSplitsOf } from '../app/solveText';
import { useApp } from '../app/store';
import { makeScramble, setInspection, setPractice, toggleOpen } from '../app/timerController';
import { useTimer } from '../app/timerStore';

/**
 * The timer page: scramble, hold-space timer, splits, the live cube and the solve history. During a
 * solve and in Practice, the screen with only the step to do.
 */
export function TimerPage() {
  const startedAt = useTimer((s) => (s.timer.type === 'running' ? s.timer.startedAt : null));
  const practice = useTimer((s) => s.practice);
  if (startedAt !== null) return <SolveScreen startedAt={startedAt} />;
  return practice ? <PracticeScreen /> : <ReadyScreen />;
}

function ReadyScreen() {
  return (
    <main className="timer-page">
      <div className="timer-layout">
        <section className="timer-main">
          <ScrambleBox />
          <TimerDigits />
          <InspectionStep />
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

/** During inspection, the step to plan: the cross. */
function InspectionStep() {
  const inspecting = useTimer(({ timer }) => 'inspectionStart' in timer && timer.inspectionStart);
  const helper = useHelper((s) => s.on);
  const cubeHere = useCubeHere();
  return typeof inspecting === 'number' && helper && cubeHere ? <CurrentStep /> : null;
}

function ScrambleBox() {
  const scramble = useTimer((s) => s.scramble);
  const scrambleError = useTimer((s) => s.scrambleError);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <div className="scramble-box">
      <div className="scramble-text">
        <AlgLine
          className="scramble"
          moves={scramble?.split(' ') ?? ['Generating scramble…']}
          size={24}
        />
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
      <Switches />
    </div>
  );
}

function Switches() {
  const idle = useTimer((s) => s.timer.type === 'idle');
  const inspection = useTimer((s) => s.inspection);
  const helper = useHelper((s) => s.on);
  const connected = useApp((s) => s.status === 'connected');
  return (
    <div className="switches">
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
      <button disabled={!idle || !connected} onClick={() => setPractice(true)}>
        Practice
      </button>
    </div>
  );
}

/** The newest solve's splits. */
function useShownSplits(): { splits: Splits | null; sub: SubSplits | null } {
  const newest = useTimer((s) => s.solves[0] ?? null);
  const sub = useMemo(() => (newest ? subSplitsOf(newest) : null), [newest]);
  return { splits: newest?.splits ?? null, sub };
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
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <div>
      <div className="history-head">
        <h2>History</h2>
        <button disabled={!idle} onClick={() => goToPage('history')}>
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
        <ExportButton name="Export solves" />
        <ImportButton name="Import solves" />
      </div>
      <ImportMessage />
    </div>
  );
}
