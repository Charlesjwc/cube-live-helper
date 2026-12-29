import { create } from 'zustand';
import { startCross, type CrossHelper } from '../core/cross';
import { startF2lTracker, type F2lTracker } from '../core/f2lTracker';
import { startTracker, type Tracker } from '../core/tracker';
import { helperSetting } from '../data/settings';

/** The helper's store (Zustand). The helper controller writes it; the step card reads it. */
export interface HelperStore {
  /** The last-layer tracker. */
  tracker: Tracker;
  /** The F2L tracker. */
  f2l: F2lTracker;
  /** The shortest cross, while the cross is not done. */
  cross: CrossHelper;
  /** The Helper switch: whether a solve shows the steps. The trackers run either way. */
  on: boolean;
}

export const useHelper = create<HelperStore>(() => ({
  tracker: startTracker(null),
  f2l: startF2lTracker(null),
  cross: startCross(null),
  on: helperSetting.load(),
}));
