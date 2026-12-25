import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOLVED, applyAlg, parseFaceTurn, toFacelets } from '../core/cube';
import type { SavedSolve } from '../data/solve';
import type { CubeConnection, CubeEvent } from '../device/types';

// "My cube is solved" during a solve, with a fake cube, a fake clock and a fake database.

const SCRAMBLE = "R U F' L D2 B";
let events = new Subject<CubeEvent>();
let now = 0;
let saved: SavedSolve[] = [];

vi.mock('../device/connect', () => ({
  connectCube: async (): Promise<CubeConnection> => ({
    library: 'demo',
    deviceName: 'Fake cube',
    mac: '',
    events$: events.asObservable(),
    requestFacelets: async () => {},
    requestBattery: async () => {},
    // A cube that never answers: the solve must stop without waiting for it.
    markSolved: () => new Promise(() => {}),
    disconnect: async () => {},
  }),
}));
vi.mock('./scramble', () => ({ newScramble: async () => 'R U' }));
vi.mock('../data/db', () => ({
  addSolve: async (solve: SavedSolve) => void saved.push(solve),
  listSolves: async () => saved,
}));

async function setUp() {
  const { session } = await import('./session');
  const { send, startTimerController } = await import('./timerController');
  const { useTimer } = await import('./timerStore');
  startTimerController();
  const connect = async () => {
    await session.connect();
    events.next({ type: 'facelets', facelets: toFacelets(applyAlg(SOLVED, SCRAMBLE)) });
  };
  /** Start the timer: the solve starts at 1000. */
  const start = () => {
    send({ type: 'spaceDown', now: 0 });
    send({ type: 'tick', now: 500 });
    send({ type: 'spaceUp', now: 1000 });
    expect(useTimer.getState().timer.type).toBe('running');
  };
  const turn = (text: string, at: number) =>
    events.next({ type: 'move', turn: parseFaceTurn(text)!, hostTime: at, cubeTime: null });
  /** Press "My cube is solved" at a time. */
  const press = async (at: number) => {
    now = at;
    void session.markSolved();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    return saved[0];
  };
  return { session, useTimer, connect, start, turn, press };
}

describe('"My cube is solved" during a solve', () => {
  beforeEach(() => {
    events = new Subject<CubeEvent>();
    now = 0;
    saved = [];
    vi.stubGlobal(
      'window',
      Object.assign(Object.create(globalThis), { addEventListener() {}, removeEventListener() {} }),
    );
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('stops at the last recorded turn, resynced and without a penalty', async () => {
    const { useTimer, connect, start, turn, press } = await setUp();
    await connect();
    start();
    turn('R', 3000);
    turn('U', 4500);
    const solve = await press(9000);
    expect(solve).toMatchObject({
      timeMs: 3500,
      resynced: true,
      cubeConnected: true,
      penalty: { plus2s: 0, dnf: false },
    });
    expect(solve.turns).toHaveLength(2);
    expect(useTimer.getState().timer.type).toBe('idle');
  });

  it('stops at the press when no turn was recorded yet', async () => {
    const { connect, start, press } = await setUp();
    await connect();
    start();
    const solve = await press(9000);
    expect(solve).toMatchObject({ timeMs: 8000, resynced: true, cubeConnected: true, turns: [] });
    expect(solve.penalty).toEqual({ plus2s: 0, dnf: false });
  });

  it('stops at the press and keeps only the total time when the solve was not recorded', async () => {
    const { connect, start, turn, press } = await setUp();
    start();
    await connect(); // after the start
    turn('R', 3000);
    const solve = await press(9000);
    expect(solve).toMatchObject({
      timeMs: 8000,
      resynced: false,
      cubeConnected: false,
      turns: [],
      splits: null,
    });
    expect(solve.penalty).toEqual({ plus2s: 0, dnf: false });
  });

  it('saves nothing when no solve is running', async () => {
    const { session, useTimer, connect } = await setUp();
    await connect();
    void session.markSolved();
    expect(useTimer.getState().timer).toEqual({ type: 'idle', last: null });
    expect(saved).toEqual([]);
  });
});
