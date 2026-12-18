import type { Observable } from 'rxjs';
import type { FaceTurn } from '../core/cube';

/**
 * Our own event and connection types. The Bluetooth library has its own, slightly different
 * types; a small "adapter" file (smartcube.ts) translates them into these, so the rest of the
 * app doesn't depend on the library. The simulated cube (demo.ts) produces the same types.
 */

export type LibraryId = 'smartcube' | 'demo';

export const LIBRARY_NAMES: Record<LibraryId, string> = {
  smartcube: 'smartcube-web-bluetooth 4.1',
  demo: 'Simulated cube (no Bluetooth)',
};

export type CubeEvent =
  | {
      type: 'move';
      turn: FaceTurn;
      /** The cube's move counter (0 to 255, then starts again), if it sends one. */
      serial?: number;
      /** Computer clock in ms. null when the library recovered a move whose message was lost. */
      hostTime: number | null;
      /** The cube's own clock in ms, if known. */
      cubeTime: number | null;
    }
  | { type: 'facelets'; facelets: string }
  | { type: 'battery'; level: number }
  | { type: 'disconnect' };

export interface CubeConnection {
  readonly library: LibraryId;
  readonly deviceName: string;
  readonly mac: string;
  readonly events$: Observable<CubeEvent>;
  requestFacelets(): Promise<void>;
  requestBattery(): Promise<void>;
  /** Tells the cube that it is solved right now (resets its own idea of the state). */
  markSolved(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface ConnectOptions {
  /**
   * Gives the library the cube's MAC address when it can't read it from the cube.
   * `lastChance` is true on the library's final attempt, when we may ask you to type it.
   */
  askForMac: (lastChance: boolean) => Promise<string | null>;
  onStatus?: (message: string) => void;
}
