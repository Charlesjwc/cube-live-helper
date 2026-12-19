import { startF2lTracker, trackF2lTurn } from '../core/f2lTracker';
import { startTracker, trackTurn } from '../core/tracker';
import { saveHelper } from '../data/settings';
import { useHelper } from './helperStore';
import { session } from './session';
import { useApp } from './store';

/**
 * Runs the F2L tracker (core/f2lTracker.ts) and the last-layer tracker (core/tracker.ts) on
 * the cube's turns, whether the timer is running or not, and whether the panel is shown or not.
 * Returns a function that stops them.
 */
export function startHelperController(): () => void {
  const startBoth = (state: Parameters<typeof startTracker>[0]) =>
    useHelper.setState({ tracker: startTracker(state), f2l: startF2lTracker(state) });
  const restart = () => startBoth(useApp.getState().cube);
  restart();
  const stopTurns = session.onTurn((e) => {
    if (e.state === null) return;
    // Each tracker has its own try/catch: an error restarts only that one.
    try {
      useHelper.setState({ f2l: trackF2lTurn(useHelper.getState().f2l, e.turn, e.state) });
    } catch (err) {
      console.error('Following F2L failed', err);
      useHelper.setState({ f2l: startF2lTracker(e.state) });
    }
    try {
      const { tracker } = trackTurn(useHelper.getState().tracker, e.turn, e.state);
      useHelper.setState({ tracker });
    } catch (err) {
      // Never let the helper break the page: start over from the cube state.
      console.error('Following the last layer failed', err);
      useHelper.setState({ tracker: startTracker(e.state) });
    }
  });
  const stopResync = session.onResync(restart);
  // Whenever the cube state is replaced rather than turned: first known, a connect, a resync,
  // or "Mark as solved". (onView also calls this at once when the state is already known.)
  const stopReset = session.onView((e) => {
    if (e.type === 'reset') startBoth(e.state);
  });
  return () => {
    stopTurns();
    stopResync();
    stopReset();
  };
}

/** The Helper switch: show or hide the panel, and remember the choice. */
export function setHelper(on: boolean): void {
  saveHelper(on);
  useHelper.setState({ on });
}
