import { STAGE_NAMES, SUB_STAGES_OF, ownTimeText } from '../../app/solveText';
import { setPractice } from '../../app/timerController';
import { useHelper } from '../../app/helperStore';
import { cubeKnown, useApp } from '../../app/store';
import { useTimer } from '../../app/timerStore';
import { isSolved } from '../../core/cube';
import { STAGES } from '../../core/stages';
import { formatTime } from '../../core/timer';
import { stageTime, type Splits, type SubSplits } from '../../core/timing';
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
  const splits = useTimer((s) => s.liveSplits);
  const sub = useTimer((s) => s.liveSubSplits);
  const hideTime = useTimer((s) => s.hideTime);
  // Hidden, the stages show that the solve is on; without them, a word does.
  const time = !hideTime ? formatTime(elapsed) : splits ? null : 'Solving';
  return (
    <div className="solve-top">
      {time && <div className="solve-time">{time}</div>}
      {splits && <Stages splits={splits} sub={sub} elapsed={elapsed} hideTime={hideTime} />}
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
  splits: Splits;
  sub: SubSplits | null;
  elapsed: number;
  /** Only "skip" shows, no times. */
  hideTime: boolean;
}

/** The four stages with their times; the one you are on counts up. */
function Stages({ splits, sub, elapsed, hideTime }: StagesProps) {
  const pllTurn = useTimer((s) => s.livePllTurn);
  const current = STAGES.findIndex((stage) => splits[stage] === null);
  return (
    <div className="stages">
      {STAGES.map((stage, i) => {
        const split = splits[stage];
        const start = i === 0 ? 0 : splits[STAGES[i - 1]]?.at;
        // A solved cube and a running timer: the last step goes on until you press space.
        const untilSpace = stage === 'pll' && split !== null;
        const state = i === current || untilSpace ? 'now' : split ? 'done' : 'later';
        let time = '';
        if (split) {
          // After a resync there are no pairs and OLL steps.
          const own = untilSpace ? elapsed - (start ?? 0) : stageTime(splits, stage);
          time = ownTimeText(stage, own, split, sub === null);
        } else if (state === 'now') time = formatTime(elapsed - (start ?? 0));
        const skipped = time === 'skip';
        if (hideTime && !skipped) time = '';
        const parts = SUB_STAGES_OF[stage];
        return (
          <div key={stage} className={`stage stage-${state}`}>
            <div className="stage-box">
              <span>{STAGE_NAMES[stage]}</span> <span className="stage-time">{time}</span>
            </div>
            {untilSpace && skipped && (!hideTime || pllTurn) && (
              <div className="split-parts">
                <span className="split-part">
                  {pllTurn} {!hideTime && formatTime(elapsed - (start ?? 0))}
                </span>
              </div>
            )}
            {sub && parts.length > 0 && state !== 'later' && (
              <SplitParts
                parts={parts}
                splits={splits}
                sub={sub}
                elapsed={elapsed}
                hideTime={hideTime}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
