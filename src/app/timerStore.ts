import { create } from 'zustand';
import { INITIAL_STATE, type StartWay, type StopWay, type TimerState } from '../core/timer';
import type { ScrambleProgress } from '../core/scrambleProgress';
import type { Splits, SubSplits } from '../core/timing';
import {
  beepsSetting,
  colorScrambleSetting,
  hideTimeSetting,
  inspectionSetting,
  scramblePictureSetting,
  startSetting,
  stopSetting,
} from '../data/settings';
import type { SavedSolve } from '../data/solve';

/** How many rows the History page had drawn, and how far you had scrolled, in pixels. */
interface HistoryPlace {
  rows: number;
  top: number;
}

/** The row of the History page that is open: a solve's id, or one of the two rows of means. */
export type OpenRow = number | 'last12' | 'all';

/** The timer's store (Zustand). The timer controller writes it; the pages read it. */
export interface TimerStore {
  timer: TimerState;
  /** performance.now() at the last event or animation frame, for drawing the digits. */
  now: number;
  inspection: boolean;
  startWay: StartWay;
  stopWay: StopWay;
  /** No times on the screen during a solve (saved). */
  hideTime: boolean;
  /** Beeps at 8 and 12 seconds of the inspection (saved). */
  beeps: boolean;
  /** null while a scramble is being generated. */
  scramble: string | null;
  /** How far you are with it; null while the timer runs or the cube can't be followed. */
  scrambleProgress: ScrambleProgress | null;
  /** Newest first. */
  solves: SavedSolve[];
  /** The saved solves were read, so a solve that isn't in the list doesn't exist. */
  solvesLoaded: boolean;
  /** Where you were on the History page when you left it, and whether to go back there. */
  historyPlace: HistoryPlace;
  returnToPlace: boolean;
  /** The History row whose details are open: one at a time. */
  openRow: OpenRow | null;
  /** Practice is open: the steps without the timer. Not remembered. */
  practice: boolean;
  /** The splits of the solve being timed; null when the cube isn't followed. */
  liveSplits: Splits | null;
  /** After a PLL that only needed a U turn, that turn, such as "U2"; otherwise empty. */
  livePllTurn: string;
  /** The pairs and OLL steps of the solve being timed; null after a resync. */
  liveSubSplits: SubSplits | null;
  /** The cube button's menu in the top bar is open. */
  cubeMenu: boolean;
  /** Finished turns of the scramble become green (saved). */
  colorScramble: boolean;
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
  startWay: startSetting.load(),
  stopWay: stopSetting.load(),
  hideTime: hideTimeSetting.load(),
  beeps: beepsSetting.load(),
  scramble: null,
  scrambleProgress: null,
  solves: [],
  solvesLoaded: false,
  historyPlace: { rows: 0, top: 0 },
  returnToPlace: false,
  openRow: null,
  practice: false,
  liveSplits: null,
  livePllTurn: '',
  liveSubSplits: null,
  cubeMenu: false,
  colorScramble: colorScrambleSetting.load(),
  scramblePicture: scramblePictureSetting.load(),
  scrambleError: null,
  saveError: null,
  importMessage: null,
}));
