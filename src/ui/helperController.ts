import { startTracker, trackTurn } from '../core/tracker';
import { saveHelper } from '../data/settings';
import { useHelper } from './helperStore';
import { session } from './session';
import { useApp } from './store';

/**
 * Runs the last-layer tracker (core/tracker.ts) on the cube's turns, whether the timer is
 * running or not, and whether the panel is shown or not. Returns a function that stops it.
 */
export function startHelperController(): () => void {
  const restart = () => useHelper.setState({ tracker: startTracker(useApp.getState().cube) });
  restart();
  const stopTurns = session.onTurn((e) => {
    if (e.state === null) return;
    const { tracker } = trackTurn(useHelper.getState().tracker, e.turn, e.state);
    useHelper.setState({ tracker });
  });
  const stopResync = session.onResync(restart);
  // Whenever the cube state is replaced rather than turned: first known, a connect, a resync,
  // or "Mark as solved". (onView also calls this at once when the state is already known.)
  const stopReset = session.onView((e) => {
    if (e.type === 'reset') useHelper.setState({ tracker: startTracker(e.state) });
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
