import type { Step } from '../core/algorithms';
import type { Penalty } from '../core/timer';
import type { Splits } from '../core/timing';

/** One last-layer case met during a solve (a "look"). */
export interface SavedLook {
  step: Step;
  /** The case, as in ALGORITHMS. */
  name: string;
  /** The color you held in front once known ('green', 'red', ...), else null. */
  front: string | null;
  /** Index in `turns` of the turn after which the case was recognized; -1 = at the start. */
  startTurn: number;
  /** Index of the turn that reached the step's goal; null if it was never reached. */
  endTurn: number | null;
  wrongTurns: number;
  /** The goal was reached by following the algorithm (not your own way). */
  followed: boolean;
}

/**
 * One saved solve. Later versions add fields and raise `format`, so old solves can still be
 * read. Format 2 (v0.3) adds `lastLayer`; format 1 solves have no looks.
 */
export interface SavedSolve {
  /** Given by the database. */
  id?: number;
  format: 1 | 2;
  /** Date.now() when the timer started. */
  date: number;
  scramble: string;
  inspection: boolean;
  inspectionMs: number | null;
  /** { plus2s, dnf }; WCA rules, so they add up. */
  penalty: Penalty;
  /** Without the penalty. */
  timeMs: number;
  stoppedBy: 'space' | 'cube';
  /** Was the cube followed during this solve. */
  cubeConnected: boolean;
  /** The cube's 54 stickers when the timer started. */
  startFacelets: string | null;
  /** A sticker check disagreed during the solve. */
  resynced: boolean;
  /** Each turn, such as "R'", with ms since the start (corrected with the cube clock). */
  turns: { turn: string; at: number }[];
  /** Null when no cube was followed. */
  splits: Splits | null;
  /** Format 2: the last-layer looks, in order; null when no cube was followed. */
  lastLayer?: SavedLook[] | null;
}
