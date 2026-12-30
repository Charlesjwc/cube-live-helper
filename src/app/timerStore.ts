import { create } from 'zustand';
import { INITIAL_STATE, type TimerState } from '../core/timer';
import type { Splits, SubSplits } from '../core/timing';
import {
  detailedSetting,
  inspectionSetting,
  scramblePictureSetting,
  subSplitsSetting,
} from '../data/settings';
import type { SavedSolve } from '../data/solve';

/** How many rows the History page had drawn, and how far you had scrolled, in pixels. */
export interface HistoryPlace {
  rows: number;
  top: number;
}

/** The timer's store (Zustand). The timer controller writes it; the pages read it. */
export interface TimerStore {
  timer: TimerState;
  /** performance.now() at the last event or animation frame, for drawing the digits. */
  now: number;
  inspection: boolean;
  /** null while a scramble is being generated. */
  scramble: string | null;
  /** Newest first. */
  solves: SavedSolve[];
  /** The saved solves were read, so a solve that isn't in the list doesn't exist. */
  solvesLoaded: boolean;
  /** Where you were on the History page when you left it, and whether to go back there. */
  historyPlace: HistoryPlace;
  returnToPlace: boolean;
  /** Practice is open: the steps without the timer. Not remembered. */
  practice: boolean;
  /** The splits of the solve being timed; null when the cube isn't followed. */
  liveSplits: Splits | null;
  /** The pairs and OLL steps of the solve being timed; null after a resync. */
  liveSubSplits: SubSplits | null;
  /** The cube button's menu in the top bar is open. */
  cubeMenu: boolean;
  /** The History page also shows the pairs and OLL steps (saved). */
  showSubSplits: boolean;
  /** Detailed mode: also show the moves you made and how many (saved). */
  detailed: boolean;
  /** The timer page shows the cube after the scramble (saved). */
  scramblePicture: boolean;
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
  solvesLoaded: false,
  historyPlace: { rows: 0, top: 0 },
  returnToPlace: false,
  practice: false,
  liveSplits: null,
  liveSubSplits: null,
  cubeMenu: false,
  showSubSplits: subSplitsSetting.load(),
  detailed: detailedSetting.load(),
  scramblePicture: scramblePictureSetting.load(),
  scrambleError: null,
  saveError: null,
  importMessage: null,
}));
