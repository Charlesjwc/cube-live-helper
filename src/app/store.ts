import { create } from 'zustand';
import type { CubeState } from '../core/cube';
import type { LibraryId } from '../device/types';

/**
 * The shared store (Zustand). It holds everything the screen shows. The session (session.ts)
 * writes to it; React components read from it and redraw when the part they use changes.
 */

export type Status = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface MoveRecord {
  n: number;
  text: string;
  /** The library recovered this turn from a lost Bluetooth message. */
  recovered: boolean;
  /** How many move-counter numbers were skipped just before this turn. */
  gapBefore: number;
  /** Milliseconds since the previous turn, by the computer clock. */
  sincePrev: number | null;
}

export interface Stats {
  moves: number;
  recoveredMoves: number;
  counterGaps: number;
  checksPassed: number;
  checksFailed: number;
  disconnects: number;
  autoReconnects: number;
  /** After a reconnect, did the cube's stickers match what we tracked? */
  reconnectMatched: number;
  reconnectDiffered: number;
  lastConnectMs: number | null;
  lastReconnectMs: number | null;
}

export const EMPTY_STATS: Stats = {
  moves: 0,
  recoveredMoves: 0,
  counterGaps: 0,
  checksPassed: 0,
  checksFailed: 0,
  disconnects: 0,
  autoReconnects: 0,
  reconnectMatched: 0,
  reconnectDiffered: 0,
  lastConnectMs: null,
  lastReconnectMs: null,
};

export interface AppState {
  library: LibraryId;
  status: Status;
  statusText: string;
  /** The last attempt to connect failed; `statusText` says why. */
  connectFailed: boolean;
  deviceName: string;
  mac: string;
  battery: number | null;
  /** Our tracked cube state, or null before the cube first reported its stickers. */
  cube: CubeState | null;
  /** The cube has reported its stickers since it connected, so `cube` is how it is now. */
  cubeRead: boolean;
  /** Result of the latest comparison of our state with the cube's own stickers. */
  lastCheck: { ok: boolean; at: number } | null;
  moves: MoveRecord[];
  stats: Stats;
  log: { at: number; text: string }[];
}

/** Whether the app sees every turn: the cube is connected and has reported its stickers. */
export const cubeKnown = (s: AppState): boolean =>
  s.status === 'connected' && s.cubeRead && s.cube !== null;

export const useApp = create<AppState>(() => ({
  library: 'smartcube',
  status: 'idle',
  statusText: 'Not connected',
  connectFailed: false,
  deviceName: '',
  mac: '',
  battery: null,
  cube: null,
  cubeRead: false,
  lastCheck: null,
  moves: [],
  stats: EMPTY_STATS,
  log: [],
}));
