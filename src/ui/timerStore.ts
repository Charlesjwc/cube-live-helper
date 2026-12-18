import { create } from 'zustand';
import { INITIAL_STATE, type TimerState } from '../core/timer';
import type { Splits } from '../core/timing';
import { loadInspection } from '../data/settings';
import type { SavedSolve } from '../data/solve';

/** The timer page's store (Zustand). The timer controller writes it; the page reads it. */
export interface TimerStore {
  timer: TimerState;
  /** performance.now() at the last event or animation frame, for drawing the digits. */
  now: number;
  inspection: boolean;
  /** null while a scramble is being generated. */
  scramble: string | null;
  /** Newest first. */
  solves: SavedSolve[];
  /** The solve whose details are open in the history. */
  openId: number | null;
  /** The splits of the solve being timed (filled in by D2). */
  liveSplits: Splits | null;
  /** The expanded history table is shown instead of the timer (not saved). */
  expanded: boolean;
  /** Why the last scramble couldn't be made; null after a success. */
  scrambleError: string | null;
  /** Why the last solve couldn't be saved; null after a success. */
  saveError: string | null;
}

export const useTimer = create<TimerStore>(() => ({
  timer: INITIAL_STATE,
  now: 0,
  inspection: loadInspection(),
  scramble: null,
  solves: [],
  openId: null,
  liveSplits: null,
  expanded: false,
  scrambleError: null,
  saveError: null,
}));
