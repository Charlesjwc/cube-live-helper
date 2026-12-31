import { useTapStart } from '../shared/useCubeHere';
import { useTimer } from '../../app/timerStore';
import {
  display,
  type InspectionDisplay,
  type InspectionPhase,
  type TimerDisplay,
} from '../../core/timer';

/** What to do with space while it is held. */
export const HOLD_TEXT = { holding: 'Keep holding', ready: 'Let go to start' };

/** Once space is tapped. */
export const TAPPED = 'Your next turn starts the timer';

interface Words {
  call?: string;
  line?: string;
}

/** The call in each phase, and the smaller line under it. 17 seconds in there is nothing. */
const WORDS: Record<InspectionPhase, (left: number, tap: boolean) => Words> = {
  armed: () => ({ line: 'Let go to start inspection' }),
  look: (_, tap) => ({ line: tap ? 'Look for the cross, then tap space' : 'Look for the cross' }),
  eight: (left) => ({ call: '8 seconds', line: `${left} left` }),
  twelve: (left) => ({ call: '12 seconds', line: `${left} left` }),
  plus2: () => ({ call: '+2', line: 'DNF after 17' }),
  dnf: () => ({}),
  turned: () => ({
    call: 'DNF',
    line: 'You turned the cube. You can change this after the solve',
  }),
};

/**
 * The band across the page during inspection. All of it changes color at 8, 12 and 15 seconds, so
 * you notice it while you look at the cube.
 */
export function InspectionBand() {
  const timer = useTimer((s) => s.timer);
  const now = useTimer((s) => s.now);
  const { hold, inspection } = display(timer, now);
  return inspection && <Band hold={hold} {...inspection} />;
}

function Band(props: InspectionDisplay & { hold: TimerDisplay['hold'] }) {
  const { seconds, left, phase, hold } = props;
  const tap = useTapStart();
  const words = WORDS[phase](left, tap);
  // A DNF stays in view when you are ready.
  if (hold === 'tapped') {
    words.line = TAPPED;
    if (phase !== 'turned') words.call = 'Ready';
  } else if (hold !== 'none') words.line = HOLD_TEXT[hold];
  return (
    <div className={`inspection inspection-${phase} ${hold === 'none' ? '' : 'inspection-held'}`}>
      <div className="inspection-seconds">{phase === 'dnf' ? '' : seconds}</div>
      <div className="inspection-words">
        <div className="inspection-call">{words.call}</div>
        <div className="inspection-line">{words.line}</div>
      </div>
    </div>
  );
}
