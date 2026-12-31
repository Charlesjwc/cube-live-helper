import {
  scrambleSeen,
  scrambleTurn,
  startScramble,
  type ScrambleProgress,
} from '../core/scrambleProgress';
import { session } from './session';
import { useApp } from './store';
import { useTimer } from './timerStore';

/**
 * Follows the cube while you scramble, for the green turns on the timer page. Only while the timer
 * is idle and the cube is connected and read. Writes `scrambleProgress` in timerStore.ts.
 */
export function followScramble(): () => void {
  /** Kept while it isn't shown, so that a lost connection doesn't lose your place. */
  let progress: ScrambleProgress | null = null;
  let following = false;

  const show = () => {
    const scrambleProgress = following ? progress : null;
    if (useTimer.getState().scrambleProgress !== scrambleProgress) {
      useTimer.setState({ scrambleProgress });
    }
  };
  /** Starts, stops or starts over when the scramble, the timer or the connection changed. */
  const update = () => {
    const { scramble, timer } = useTimer.getState();
    const { status, cubeRead, cube } = useApp.getState();
    const can = timer.type === 'idle' && status === 'connected' && cubeRead;
    const was = following;
    following = can && scramble !== null && cube !== null;
    if (following && progress?.scramble !== scramble) progress = startScramble(scramble!, cube!);
    else if (following && !was) progress = scrambleSeen(progress!, cube!);
    show();
  };

  const stops = [
    useTimer.subscribe(update),
    useApp.subscribe(update),
    session.onTurn(({ turn, state }) => {
      if (!following || !progress || !state) return;
      progress = scrambleTurn(progress, turn, state);
      show();
    }),
    session.onResync(() => {
      const { cube } = useApp.getState();
      if (!following || !progress || !cube) return;
      progress = scrambleSeen(progress, cube);
      show();
    }),
  ];
  update();
  return () => {
    stops.forEach((stop) => stop());
    useTimer.setState({ scrambleProgress: null });
  };
}
