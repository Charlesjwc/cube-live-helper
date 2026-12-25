import { create } from 'zustand';
import { INITIAL_STATE, type TimerState } from '../core/timer';
import type { Splits, SubSplits } from '../core/timing';
import { inspectionSetting, subSplitsSetting } from '../data/settings';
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
  /** The splits of the solve being timed. */
  liveSplits: Splits | null;
  /** The pairs and OLL steps of the solve being timed; null after a resync. */
  liveSubSplits: SubSplits | null;
  /** The expanded history table is shown instead of the timer (not saved). */
  expanded: boolean;
  /** The expanded table also shows the pairs and OLL steps (saved). */
  showSubSplits: boolean;
  /** Why the last scramble couldn't be made; null after a success. */
  scrambleError: string | null;
  /** Why the last solve couldn't be saved; null after a success. */
  saveError: string | null;
  /** What the last import did, until the next import or export. */
  importMessage: { text: string; error: boolean } | null;
}

export const useTimer = create<TimerStore>(() => ({
  timer: INITIAL_STATE,
  now: 0,
  inspection: inspectionSetting.load(),
  scramble: null,
  solves: [],
  openId: null,
  liveSplits: null,
  liveSubSplits: null,
  expanded: false,
  showSubSplits: subSplitsSetting.load(),
  scrambleError: null,
  saveError: null,
  importMessage: null,
}));
