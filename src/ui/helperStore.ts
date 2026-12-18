import { create } from 'zustand';
import { startTracker, type Tracker } from '../core/tracker';
import { loadHelper } from '../data/settings';

/** The last-layer helper's store (Zustand). The helper controller writes it; the panel reads it. */
export interface HelperStore {
  tracker: Tracker;
  /** The Helper switch: whether the panel is shown. The tracker runs either way. */
  on: boolean;
}

export const useHelper = create<HelperStore>(() => ({
  tracker: startTracker(null),
  on: loadHelper(),
}));
