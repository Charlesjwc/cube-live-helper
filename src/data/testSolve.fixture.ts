import { NO_PENALTY } from '../core/timer';
import type { SavedSolve } from './solve';

/** A saved solve for tests, with the given date and anything else overridden. */
export function makeSolve(date: number, extra: Partial<SavedSolve> = {}): SavedSolve {
  return {
    format: 1,
    date,
    scramble: "R U R' U'",
    inspection: false,
    inspectionMs: null,
    penalty: NO_PENALTY,
    timeMs: 12340,
    stoppedBy: 'space',
    cubeConnected: false,
    startFacelets: null,
    resynced: false,
    turns: [],
    splits: null,
    ...extra,
  };
}
