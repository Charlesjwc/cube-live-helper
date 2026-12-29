import { startCross, trackCrossTurn, warmCrossTable } from '../core/cross';
import { f2lPause, startF2lTracker, trackF2lTurn } from '../core/f2lTracker';
import { PAUSE_RESTART_MS } from '../core/follow';
import type { CubeState } from '../core/cube';
import { pauseTracker, startTracker, trackTurn } from '../core/tracker';
import { helperSetting } from '../data/settings';
import { useHelper } from './helperStore';
import { session } from './session';
import { useApp } from './store';

/**
 * After each turn, one timer for the pause: when a helper is off, no turns for 5 seconds and it
 * starts over from the cube as it is.
 */
let pauseTimer: ReturnType<typeof setTimeout> | null = null;

function clearPause(): void {
  if (pauseTimer !== null) clearTimeout(pauseTimer);
  pauseTimer = null;
}

/** Start all three trackers from a cube state. */
function startAll(state: CubeState | null): void {
  clearPause();
  useHelper.setState({
    tracker: startTracker(state),
    f2l: startF2lTracker(state),
    cross: startCross(state),
  });
}

/**
 * "Start this step over": all three trackers start again from the cube as it is. If your turns broke
 * F2L or the cross, the helper goes back to that step. The timer and what is saved don't change.
 */
export function restartHelper(): void {
  startAll(useApp.getState().cube);
}

/**
 * Runs the cross helper (core/cross.ts), the F2L tracker (core/f2lTracker.ts) and the
 * last-layer tracker (core/tracker.ts) on the cube's turns, whether or not the timer is running
 * or their step is shown.
 * Returns a function that stops them.
 */
export function startHelperController(): () => void {
  // Build the cross table now, so the first turn doesn't wait for it.
  warmCrossTable();
  restartHelper();
  const stopTurns = session.onTurn((e) => {
    if (e.state === null) {
      // The cube state is lost: a pending pause must not act on an old state.
      clearPause();
      return;
    }
    // Each tracker has its own try/catch: an error restarts only that one.
    try {
      useHelper.setState({ cross: trackCrossTurn(useHelper.getState().cross, e.turn, e.state) });
    } catch (err) {
      console.error('Following the cross failed', err);
      try {
        useHelper.setState({ cross: startCross(e.state) });
      } catch (err2) {
        // A cross error must never stop the other trackers from getting the turn.
        console.error('Starting the cross over failed', err2);
        useHelper.setState({ cross: { kind: 'none' } });
      }
    }
    try {
      useHelper.setState({ f2l: trackF2lTurn(useHelper.getState().f2l, e.turn, e.state) });
    } catch (err) {
      console.error('Following F2L failed', err);
      useHelper.setState({ f2l: startF2lTracker(e.state) });
    }
    clearPause();
    const lastState = e.state;
    pauseTimer = setTimeout(() => {
      pauseTimer = null;
      // The last layer off means F2L is broken: both helpers start over, back to F2L.
      const lastLayerOff = useHelper.getState().tracker.kind === 'off';
      if (lastLayerOff) {
        try {
          useHelper.setState({
            tracker: pauseTracker(useHelper.getState().tracker, lastState).tracker,
          });
        } catch (err) {
          console.error('Starting the last layer over after a pause failed', err);
          useHelper.setState({ tracker: startTracker(lastState) });
        }
      }
      try {
        const f2l = useHelper.getState().f2l;
        useHelper.setState({
          f2l: lastLayerOff ? startF2lTracker(lastState) : f2lPause(f2l, lastState),
        });
      } catch (err) {
        console.error('Starting F2L over after a pause failed', err);
        useHelper.setState({ f2l: startF2lTracker(lastState) });
      }
    }, PAUSE_RESTART_MS);
    try {
      const { tracker } = trackTurn(useHelper.getState().tracker, e.turn, e.state);
      useHelper.setState({ tracker });
    } catch (err) {
      // Never let the helper break the page: start over from the cube state.
      console.error('Following the last layer failed', err);
      useHelper.setState({ tracker: startTracker(e.state) });
    }
  });
  const stopResync = session.onResync(restartHelper);
  // Whenever the cube state is replaced rather than turned: first known, a connect, a resync,
  // or "My cube is solved". (onView also calls this at once when the state is already known.)
  const stopReset = session.onView((e) => {
    if (e.type === 'reset') startAll(e.state);
  });
  return () => {
    clearPause();
    stopTurns();
    stopResync();
    stopReset();
  };
}

/** The Helper switch: show or hide the steps during a solve, and remember the choice. */
export function setHelper(on: boolean): void {
  helperSetting.save(on);
  useHelper.setState({ on });
}
