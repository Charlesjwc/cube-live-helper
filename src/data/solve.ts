import type { Penalty } from '../core/timer';
import type { Splits } from '../core/timing';

/**
 * One saved solve, format 1. Later versions add fields and raise `format`, so old solves can
 * still be read.
 */
export interface SavedSolve {
  /** Given by the database. */
  id?: number;
  format: 1;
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
}
