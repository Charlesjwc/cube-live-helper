import { Subject } from 'rxjs';
import { FACES, SOLVED, applyTurn, parseFaceTurn, toFacelets, type FaceTurn } from '../core/cube';
import type { CubeConnection, CubeEvent } from './types';

/**
 * A pretend cube for trying the page without Bluetooth (open the page with ?demo).
 *
 * It turns in bursts: 5 to 15 random quarter turns half a second apart, then a 3 second pause,
 * over and over. The pauses let the page's sticker check (after 1.2 s without a turn) run. It
 * answers sticker and battery requests like a real cube.
 *
 * For automatic tests, `window.demoCube` can also:
 * - `sleep(seconds)`: drop the connection and refuse to reconnect for a while, like a cube that
 *   went to sleep.
 * - `skipNextTurn()`: make the next turn without reporting it, like a turn lost over Bluetooth,
 *   so the page should notice a mismatch.
 * - `state()`: the pretend cube's true state.
 * - `pause()` / `resume()`: stop and restart the random bursts (paused stays paused across
 *   connects).
 * - `play(alg, everyMs = 150)`: turn the pretend cube through `alg` (face turns only), reporting
 *   each written turn as one move, `everyMs` apart (`skipNextTurn` applies here too). Resolves
 *   after the last turn.
 * - `setup(turns)`: apply face turns to the pretend cube without reporting them, to set up a
 *   position (for example a last-layer case). The page reads it at its next sticker check.
 */
const TURN_EVERY_MS = 500;
const PAUSE_MS = 3000;
const MIN_BURST = 5;
const MAX_BURST = 15;

let state = SOLVED;
let asleepUntil = 0;
let skipNext = false;
let paused = false;
let current: { events: Subject<CubeEvent>; timer: number } | null = null;

function stop(): void {
  if (!current) return;
  clearTimeout(current.timer);
  current.events.next({ type: 'disconnect' });
  current.events.complete();
  current = null;
}

function randomTurn(): FaceTurn {
  return {
    face: FACES[Math.floor(Math.random() * 6)],
    amount: Math.random() < 0.5 ? 1 : 3,
  };
}

function randomBurstLength(): number {
  return MIN_BURST + Math.floor(Math.random() * (MAX_BURST - MIN_BURST + 1));
}

export async function connectDemo(): Promise<CubeConnection> {
  if (Date.now() < asleepUntil) throw new Error('Demo cube is asleep');
  stop();
  const events = new Subject<CubeEvent>();
  const session = { events, timer: 0 };
  let left = randomBurstLength();

  const step = () => {
    if (paused) {
      session.timer = window.setTimeout(step, TURN_EVERY_MS);
      return;
    }
    const turn = randomTurn();
    state = applyTurn(state, turn);
    if (skipNext) skipNext = false;
    else events.next({ type: 'move', turn, hostTime: performance.now(), cubeTime: null });
    left--;
    let wait = TURN_EVERY_MS;
    if (left === 0) {
      left = randomBurstLength();
      wait = PAUSE_MS;
    }
    session.timer = window.setTimeout(step, wait);
  };
  session.timer = window.setTimeout(step, TURN_EVERY_MS);
  current = session;

  const reply = (e: CubeEvent) => setTimeout(() => events.next(e), 50);
  return {
    library: 'demo',
    deviceName: 'Demo cube',
    mac: '00:00:00:00:00:00',
    events$: events.asObservable(),
    requestFacelets: async () => void reply({ type: 'facelets', facelets: toFacelets(state) }),
    requestBattery: async () => void reply({ type: 'battery', level: 100 }),
    markSolved: async () => {
      state = SOLVED;
    },
    disconnect: async () => stop(),
  };
}

declare global {
  interface Window {
    demoCube?: {
      sleep: (seconds?: number) => void;
      skipNextTurn: () => void;
      state: () => typeof state;
      pause: () => void;
      resume: () => void;
      play: (alg: string, everyMs?: number) => Promise<void>;
      setup: (turns: string) => void;
    };
  }
}

if (typeof window !== 'undefined') {
  window.demoCube = {
    sleep: (seconds = 5) => {
      asleepUntil = Date.now() + seconds * 1000;
      stop();
    },
    skipNextTurn: () => {
      skipNext = true;
    },
    state: () => state,
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
    },
    play: async (alg, everyMs = 150) => {
      const turns = faceTurns(alg);
      for (const turn of turns) {
        await new Promise((r) => setTimeout(r, everyMs));
        state = applyTurn(state, turn);
        if (skipNext) skipNext = false;
        else
          current?.events.next({ type: 'move', turn, hostTime: performance.now(), cubeTime: null });
      }
    },
    setup: (alg) => {
      state = faceTurns(alg).reduce(applyTurn, state);
    },
  };
}

function faceTurns(alg: string): FaceTurn[] {
  return alg
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => {
      const turn = parseFaceTurn(text);
      if (!turn) throw new Error(`Not a face turn: ${text}`);
      return turn;
    });
}
