import { useTimer } from '../../app/timerStore';
import { display, type InspectionDisplay, type InspectionPhase } from '../../core/timer';

/** What to do with space while it is held. */
export const HOLD_TEXT = { holding: 'Keep holding', ready: 'Let go to start' };

/** The call in each phase, and the smaller line under it. After a DNF there is nothing. */
const WORDS: Record<InspectionPhase, (left: number) => { call?: string; line?: string }> = {
  armed: () => ({ line: 'Let go to start inspection' }),
  look: () => ({ line: 'Look for the cross' }),
  eight: (left) => ({ call: '8 seconds', line: `${left} left` }),
  twelve: (left) => ({ call: '12 seconds', line: `${left} left` }),
  plus2: () => ({ call: '+2', line: 'DNF after 17' }),
  dnf: () => ({}),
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

function Band(props: InspectionDisplay & { hold: 'none' | 'holding' | 'ready' }) {
  const { seconds, left, phase, hold } = props;
  const { call, line } = WORDS[phase](left);
  return (
    <div className={`inspection inspection-${phase} ${hold === 'none' ? '' : 'inspection-held'}`}>
      <div className="inspection-seconds">{phase === 'dnf' ? '' : seconds}</div>
      <div className="inspection-words">
        <div className="inspection-call">{call}</div>
        <div className="inspection-line">{hold === 'none' ? line : HOLD_TEXT[hold]}</div>
      </div>
    </div>
  );
}
