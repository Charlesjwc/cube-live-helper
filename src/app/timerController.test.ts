import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOLVED, applyAlg, parseFaceTurn, toFacelets } from '../core/cube';
import type { SavedSolve } from '../data/solve';
import type { CubeConnection, CubeEvent } from '../device/types';

// "My cube is solved" during a solve, and starting with a tap, with a fake cube, a fake clock and a fake database.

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
const beep = vi.fn();
vi.mock('./beep', () => ({ beep: (times: number) => beep(times) }));
vi.mock('./scramble', () => ({ newScramble: async () => 'R U' }));
vi.mock('../data/db', () => ({
  addSolve: async (solve: SavedSolve) => void saved.push(solve),
  listSolves: async () => saved,
}));

async function setUp(scramble = SCRAMBLE) {
  const { session } = await import('./session');
  const { send, startTimerController } = await import('./timerController');
  const { useTimer } = await import('./timerStore');
  startTimerController();
  const connect = async () => {
    await session.connect();
    events.next({ type: 'facelets', facelets: toFacelets(applyAlg(SOLVED, scramble)) });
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

describe('the timer with a cube', () => {
  beforeEach(() => {
    events = new Subject<CubeEvent>();
    now = 0;
    saved = [];
    vi.stubGlobal(
      'window',
      Object.assign(Object.create(globalThis), { addEventListener() {}, removeEventListener() {} }),
    );
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('location', { hash: '' });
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
    expect(solve.splits).toEqual({ cross: null, f2l: null, oll: null, pll: null });
    expect(useTimer.getState().timer.type).toBe('idle');
  });

  it('keeps the stages that were reached and leaves the others empty', async () => {
    const { connect, start, turn, press } = await setUp("L D L' F2");
    await connect();
    start();
    turn('F2', 3000); // the cross
    turn('R', 4000);
    const solve = await press(9000);
    expect(solve.timeMs).toBe(3000);
    expect(solve.splits).toEqual({
      cross: { at: 2000, moves: 1 },
      f2l: null,
      oll: null,
      pll: null,
    });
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

  it('starts at the first turn after a tap, from the cube before it', async () => {
    const { session, useTimer, connect, turn } = await setUp("L D L' F2");
    const { send } = await import('./timerController');
    useTimer.setState({ startWay: 'tap' });
    // Without the cube a tap is the start of a hold.
    send({ type: 'spaceDown', now: 0 });
    expect(useTimer.getState().timer.type).toBe('holding');
    send({ type: 'spaceUp', now: 100 });

    await connect();
    send({ type: 'spaceDown', now: 200 });
    expect(useTimer.getState().timer.type).toBe('tapped');
    await session.disconnect();
    expect(useTimer.getState().timer.type).toBe('idle');

    await connect();
    send({ type: 'spaceDown', now: 300 });
    turn('F2', 5000); // the cross
    expect(useTimer.getState()).toMatchObject({
      timer: { type: 'running', startedAt: 5000 },
      liveTries: [
        { stage: 'cross', end: 0, moves: 1 },
        { stage: 'f2l', end: null },
      ],
    });
    for (const [i, text] of ['L', "D'", "L'"].entries()) turn(text, 6000 + i * 500);
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      timeMs: 2000,
      stoppedBy: 'cube',
      startFacelets: toFacelets(applyAlg(SOLVED, "L D L' F2")),
      turns: [{ turn: 'F2', at: 0 }, { at: 1000 }, { at: 1500 }, { at: 2000 }],
    });
  });

  it('does not start on another page, or on a turn whose message was lost', async () => {
    const { useTimer, connect, turn } = await setUp();
    const { send } = await import('./timerController');
    useTimer.setState({ startWay: 'tap' });
    await connect();
    send({ type: 'spaceDown', now: 100 });
    events.next({ type: 'move', turn: parseFaceTurn('R')!, hostTime: null, cubeTime: null });
    expect(useTimer.getState().timer.type).toBe('tapped');
    location.hash = '#history';
    turn('U', 200);
    expect(useTimer.getState().timer.type).toBe('tapped');
    location.hash = '';
    turn('F', 300);
    expect(useTimer.getState().timer).toMatchObject({ type: 'running', startedAt: 300 });
  });

  it('beeps at 8 and 12 seconds of the inspection, only when that is on', async () => {
    const { useTimer } = await setUp();
    const { send } = await import('./timerController');
    const inspect = () => {
      beep.mockClear();
      for (const at of [0, 7900, 8000, 8100, 12000, 12100, 16000]) {
        now = at;
        if (at === 0) {
          send({ type: 'spaceDown', now });
          send({ type: 'spaceUp', now });
        } else send({ type: 'tick', now });
      }
      send({ type: 'escape', now });
      return beep.mock.calls.flat();
    };
    useTimer.setState({ inspection: true, beeps: true });
    expect(inspect()).toEqual([1, 2]);
    useTimer.setState({ beeps: false });
    expect(inspect()).toEqual([]);
  });

  it('counts a turn during inspection on every page', async () => {
    const { useTimer, connect, turn } = await setUp();
    const { send } = await import('./timerController');
    useTimer.setState({ inspection: true });
    await connect();
    send({ type: 'spaceDown', now: 100 });
    send({ type: 'spaceUp', now: 200 });
    location.hash = '#history';
    turn('U', 300);
    expect(useTimer.getState().timer).toMatchObject({ type: 'inspecting', turned: true });
  });
});
