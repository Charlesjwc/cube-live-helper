import { cubeKnown, useApp } from '../../app/store';
import { useTimer } from '../../app/timerStore';

/** Whether there is a cube to help with; one that is reconnecting counts. */
export const useCubeHere = () =>
  useApp((s) => s.status === 'connected' || s.status === 'reconnecting');

/** Whether a tap of space gets the timer ready for your next turn: only when the app sees the turns. */
export const useTapStart = () => {
  const known = useApp(cubeKnown);
  return useTimer((s) => s.startWay === 'tap') && known;
};
