import { uTurnsText } from '../../app/solveFacts';
import { STAGE_NAMES, tryTimeText } from '../../app/solveText';
import { setPractice } from '../../app/timerController';
import { useHelper } from '../../app/helperStore';
import { cubeKnown, useApp } from '../../app/store';
import { useTimer } from '../../app/timerStore';
import { isSolved } from '../../core/cube';
import { stagesLeft, type TimedTry } from '../../core/timedTries';
import { formatTime } from '../../core/timer';
import { CurrentStep } from './CurrentStep';
import { PressSpace } from './PressSpace';
import { InspectionBand } from './InspectionBand';
import { SplitParts } from '../shared/SplitParts';
import { useCubeHere } from '../shared/useCubeHere';

/** The screen during a solve: the time, the stages and the step to do now. */
export function SolveScreen({ startedAt }: { startedAt: number }) {
  const cubeHere = useCubeHere();
  const step = useHelper((s) => s.on) && cubeHere;
  const solved = useApp((s) => cubeKnown(s) && isSolved(s.cube!));
  return (
    <main className={`solve-screen ${step ? '' : 'solve-screen-time'}`}>
      <SolveTop startedAt={startedAt} pressSpace={!step && solved} />
      {step && <CurrentStep />}
    </main>
  );
}

/** The screen during inspection: the band, and the cross to plan. */
export function InspectionScreen() {
  const cubeHere = useCubeHere();
  const helper = useHelper((s) => s.on);
  return (
    <main className="solve-screen inspection-screen">
      <InspectionBand />
      {helper && cubeHere && <CurrentStep />}
    </main>
  );
}

/** The time and the stages. Apart from the step, because only these are drawn again every frame. */
function SolveTop({ startedAt, pressSpace }: { startedAt: number; pressSpace: boolean }) {
  const elapsed = useTimer((s) => s.now) - startedAt;
  const tries = useTimer((s) => s.liveTries);
  const hideTime = useTimer((s) => s.hideTime);
  // Hidden, the stages show that the solve is on; without them, a word does.
  const time = !hideTime ? formatTime(elapsed) : tries ? null : 'Solving';
  return (
    <div className="solve-top">
      {time && <div className="solve-time">{time}</div>}
      {tries && <Stages tries={tries} elapsed={elapsed} hideTime={hideTime} />}
      {pressSpace && <PressSpace />}
    </div>
  );
}

/** The same steps without the timer. Nothing is saved. */
export function PracticeScreen() {
  return (
    <main className="solve-screen">
      <div className="practice-top">
        <h1>Practice, not timed</h1>
        <button onClick={() => setPractice(false)}>Back to timer</button>
      </div>
      <CurrentStep />
    </main>
  );
}

interface StagesProps {
  tries: TimedTry[];
  elapsed: number;
  /** Only "skip" shows, no times. */
  hideTime: boolean;
}

/** More boxes than this go on a second line. */
const BOXES_ON_A_LINE = 7;

/**
 * A box for each try with its time, and one for each step still to come. The one you are on counts
 * up. Without a mistake these are the four stages.
 */
function Stages({ tries, elapsed, hideTime }: StagesProps) {
  const left = stagesLeft(tries);
  const mistakes = tries.some((t) => t.mistake);
  const count = tries.length + left.length;
  let columns: string | undefined;
  if (mistakes) {
    // The step you are on gets the room its parts need.
    const now = 'minmax(max-content, 1.5fr)';
    columns =
      count > BOXES_ON_A_LINE
        ? `repeat(${BOXES_ON_A_LINE}, minmax(0, 1fr))`
        : [
            ...tries.slice(1).map(() => 'minmax(0, 1fr)'),
            now,
            ...left.map(() => 'minmax(0, 0.8fr)'),
          ].join(' ');
  }
  return (
    <div
      className={`stages ${mistakes ? 'stages-tries' : ''} ${count > BOXES_ON_A_LINE ? 'stages-two-lines' : ''}`}
      style={{ gridTemplateColumns: columns }}
    >
      {tries.map((t, i) => (
        <TryBox
          key={i}
          of={t}
          now={i === tries.length - 1}
          // After a mistake there is only room for the parts of the step you are on.
          parts={!mistakes || i === tries.length - 1}
          elapsed={elapsed}
          hideTime={hideTime}
        />
      ))}
      {left.map((stage) => (
        <div key={stage} className="stage stage-later">
          <div className="stage-box">
            <span>{STAGE_NAMES[stage]}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

interface TryBoxProps {
  of: TimedTry;
  /** The step you are on, or a solved cube with the timer still running: it counts up. */
  now: boolean;
  parts: boolean;
  elapsed: number;
  hideTime: boolean;
}

function TryBox({ of, now, parts, elapsed, hideTime }: TryBoxProps) {
  // The last step goes on until you press space.
  const time =
    now && of.end === null
      ? formatTime(elapsed - of.start)
      : tryTimeText(of, now ? elapsed : of.end);
  const skipped = time === 'skip';
  const uTurn = now && skipped ? uTurnsText(of.turns) : '';
  return (
    <div className={`stage stage-${of.mistake ? 'mistake' : now ? 'now' : 'done'}`}>
      <div className="stage-box">
        <span>{STAGE_NAMES[of.stage]}</span>{' '}
        <span className="stage-time">{hideTime && !skipped ? '' : time}</span>
      </div>
      {now && skipped && (!hideTime || uTurn) && (
        <div className="split-parts">
          <span className="split-part">
            {uTurn} {!hideTime && formatTime(elapsed - of.start)}
          </span>
        </div>
      )}
      {of.mistake && (
        <div className="split-parts">
          <span className="split-part mistake-text">mistake</span>
        </div>
      )}
      {parts && of.parts.length > 0 && <SplitParts of={of} elapsed={elapsed} hideTime={hideTime} />}
    </div>
  );
}
