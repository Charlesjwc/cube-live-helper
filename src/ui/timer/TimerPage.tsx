import { useMemo, type CSSProperties } from 'react';
import { setHelper } from '../../app/helperController';
import { useHelper } from '../../app/helperStore';
import { cubeKnown, useApp } from '../../app/store';
import { makeScramble, setPractice } from '../../app/timerController';
import { setInspection } from '../../app/savedSolves';
import { useTimer } from '../../app/timerStore';
import { formatFaceTurn, sameState, scrambledState } from '../../core/cube';
import { display } from '../../core/timer';
import { AlgLine, type Move } from '../shared/AlgLine';
import { ConnectCard } from './ConnectCard';
import { CubeView } from '../shared/CubeView';
import { HOLD_TEXT, TAPPED } from '../solving/InspectionBand';
import { RecentSolves } from './RecentSolves';
import { ScramblePicture } from './ScramblePicture';
import { InspectionScreen, PracticeScreen, SolveScreen } from '../solving/SolveScreen';
import { useCubeHere, useTapStart } from '../shared/useCubeHere';

/**
 * The timer page: scramble, hold-space timer, the live cube, the last solve and the newest ones.
 * During inspection, a solve and Practice, a screen with only what matters then.
 */
export function TimerPage() {
  const startedAt = useTimer((s) => (s.timer.type === 'running' ? s.timer.startedAt : null));
  const inspecting = useTimer(({ timer, now }) => display(timer, now).inspection !== null);
  const practice = useTimer((s) => s.practice);
  if (inspecting) return <InspectionScreen />;
  if (startedAt !== null) return <SolveScreen startedAt={startedAt} />;
  return practice ? <PracticeScreen /> : <ReadyScreen />;
}

function ReadyScreen() {
  const cubeHere = useCubeHere();
  // Without a cube the time shows only once you time a solve.
  const timing = useTimer(({ timer }) => timer.type !== 'idle' || timer.last !== null);
  return (
    <main className="timer-page">
      <ScrambleCard />
      {cubeHere || timing ? <TimerDigits /> : <ConnectCard />}
      <RecentSolves />
    </main>
  );
}

/** The scramble, and whether you did it right. */
function ScrambleCard() {
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <section className="card scramble-card">
      <div className="scramble-head">
        <div>
          <span>Scramble with white on top, green in front</span>
          <ScrambledCorrectly />
          <WrongTurn />
        </div>
        <button disabled={!idle} onClick={() => void makeScramble()}>
          New scramble
        </button>
      </div>
      <Scramble />
    </section>
  );
}

/** How far you are with the scramble; null when it isn't followed or that is off in the settings. */
const useProgress = () => useTimer((s) => (s.colorScramble ? s.scrambleProgress : null));

function Scramble() {
  const scramble = useTimer((s) => s.scramble);
  const error = useTimer((s) => s.scrambleError);
  const progress = useProgress();
  if (scramble === null && error) return <p className="scramble-error error-line">{error}</p>;
  // Finished turns are green, and the next one is underlined while you are on the way.
  const colored = (text: string, i: number): Move => {
    if (progress === null) return { text };
    if (i < progress.done) return { text, className: 'scramble-done' };
    const next = progress.kind === 'on' && i === progress.done;
    return { text, className: next ? 'scramble-next' : undefined };
  };
  return (
    <AlgLine
      className={`scramble ${scramble === null ? 'scramble-wait' : ''}`}
      moves={scramble?.split(' ').map(colored) ?? ['Generating scramble…']}
      size={60}
    />
  );
}

/** Says so while your cube is exactly as the scramble leaves it, and the app can see it. */
function ScrambledCorrectly() {
  const scramble = useTimer((s) => s.scramble);
  const cube = useApp((s) => (cubeKnown(s) ? s.cube : null));
  const target = useMemo(() => (scramble === null ? null : scrambledState(scramble)), [scramble]);
  const right = cube !== null && target !== null && sameState(cube, target);
  // Always there, so that screen readers notice when the text comes.
  return (
    <strong role="status" className="scrambled">
      {right && 'Scrambled correctly'}
    </strong>
  );
}

/** How to get back to the scramble after a wrong turn. */
function WrongTurn() {
  const undo = useProgress()?.undo ?? [];
  if (undo.length === 0) return null;
  return (
    <span className={`scramble-wrong ${undo.length > 3 ? 'scramble-wrong-long' : ''}`} role="alert">
      Wrong turn, undo with <strong>{undo.map(formatFaceTurn).join(' ')}</strong>
    </span>
  );
}

/** Your cube as it is now, to compare with the picture of the scramble. */
function YourCube() {
  const waiting = useApp((s) => s.status === 'connected' && s.cube === null);
  return (
    <figure className="check-picture your-cube">
      <CubeView />
      <figcaption>{waiting ? 'Waiting for the cube…' : 'Your cube'}</figcaption>
    </figure>
  );
}

function TimerDigits() {
  const timer = useTimer((s) => s.timer);
  const now = useTimer((s) => s.now);
  const saveError = useTimer((s) => s.saveError);
  const cubeHere = useCubeHere();
  const { text, hold } = display(timer, now);
  const startHint = useStartHint();
  return (
    <section className="timer-box">
      <div className="digits-box">
        <div
          className={`digits digits-${hold}`}
          style={{ '--digits-width': digitsWidth(text) } as CSSProperties}
        >
          {text}
        </div>
      </div>
      {saveError && <p className="error-line">{saveError}</p>}
      <div className="under-time">
        {cubeHere && <YourCube />}
        <div className="under-time-middle">
          <p className="hint">
            {hold === 'none' ? startHint : hold === 'tapped' ? `Ready. ${TAPPED}` : HOLD_TEXT[hold]}
          </p>
          <Switches />
        </div>
        <ScramblePicture />
      </div>
    </section>
  );
}

/** How to start the timer. */
function useStartHint(): string {
  const tap = useTapStart();
  const inspection = useTimer((s) => s.inspection);
  if (!tap) return 'Hold space, then let go to start';
  return inspection
    ? 'Tap space to start the inspection'
    : 'Tap space, then your next turn starts the timer';
}

/** How wide a time is in our font, as a multiple of the text size. A little too wide is fine. */
function digitsWidth(text: string): number {
  const widthOf = (char: string) => {
    if (char === '.') return 0.26;
    if (char === ':') return 0.34;
    return /[A-Z]/.test(char) ? 0.62 : 0.53;
  };
  return [...text].reduce((sum, char) => sum + widthOf(char), 0);
}

function Switches() {
  const idle = useTimer((s) => s.timer.type === 'idle');
  const inspection = useTimer((s) => s.inspection);
  const helper = useHelper((s) => s.on);
  const connected = useApp((s) => s.status === 'connected');
  return (
    <div className="switches">
      <button
        className={inspection ? 'selected' : ''}
        disabled={!idle}
        onClick={() => setInspection(!inspection)}
      >
        Inspection {inspection ? 'on' : 'off'}
      </button>
      <button className={helper ? 'selected' : ''} onClick={() => setHelper(!helper)}>
        Helper {helper ? 'on' : 'off'}
      </button>
      <button disabled={!idle || !connected} onClick={() => setPractice(true)}>
        Practice
      </button>
    </div>
  );
}
