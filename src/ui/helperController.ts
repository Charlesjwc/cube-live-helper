import {
  F2L_RESUME_AFTER_PAUSE_MS,
  f2lPause,
  startF2lTracker,
  trackF2lTurn,
} from '../core/f2lTracker';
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
  // After each turn, a timer for the F2L pause: when off, no turns for 5 seconds with the cross
  // done and the F2L helper starts fresh (spec docs/specs/v0.4-f2l-pause.md).
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  const clearPause = () => {
    if (pauseTimer !== null) clearTimeout(pauseTimer);
    pauseTimer = null;
  };
  const startBoth = (state: Parameters<typeof startTracker>[0]) => {
    clearPause();
    useHelper.setState({ tracker: startTracker(state), f2l: startF2lTracker(state) });
  };
  const restart = () => startBoth(useApp.getState().cube);
  restart();
  const stopTurns = session.onTurn((e) => {
    if (e.state === null) {
      // The cube state is lost: a pending pause must not act on an old state.
      clearPause();
      return;
    }
    // Each tracker has its own try/catch: an error restarts only that one.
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
      try {
        useHelper.setState({ f2l: f2lPause(useHelper.getState().f2l, lastState) });
      } catch (err) {
        console.error('Resuming F2L after a pause failed', err);
        useHelper.setState({ f2l: startF2lTracker(lastState) });
      }
    }, F2L_RESUME_AFTER_PAUSE_MS);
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
    clearPause();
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
