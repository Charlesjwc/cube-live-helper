import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOLVED, applyAlg, isSolved, sameState, toFacelets, type FaceTurn } from '../core/cube';
import type { CubeConnection, CubeEvent } from '../device/types';

// A fake cube connection that the test drives by hand: it sends events and records requests.
const fake = {
  events: new Subject<CubeEvent>(),
  requestFacelets: vi.fn(async () => {}),
  markSolved: vi.fn(async () => {}),
};

vi.mock('../device/connect', () => ({
  connectCube: async (): Promise<CubeConnection> => ({
    library: 'demo',
    deviceName: 'Fake cube',
    mac: '',
    events$: fake.events.asObservable(),
    requestFacelets: fake.requestFacelets,
    requestBattery: async () => {},
    markSolved: fake.markSolved,
    disconnect: async () => {},
  }),
  webBluetoothAvailable: () => true,
}));

const R: FaceTurn = { face: 'R', amount: 1 };
const U: FaceTurn = { face: 'U', amount: 1 };

function move(turn: FaceTurn, serial?: number) {
  fake.events.next({ type: 'move', turn, serial, hostTime: Date.now(), cubeTime: null });
}

function stickers(alg: string) {
  fake.events.next({ type: 'facelets', facelets: toFacelets(applyAlg(SOLVED, alg)) });
}

// Each test gets a fresh session and store.
async function connected() {
  const { session } = await import('./session');
  const { useApp } = await import('./store');
  await session.connect();
  stickers(''); // the cube reports it is solved
  return { session, useApp };
}

describe('cube session', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // The session uses window.setTimeout and friends; in Node those live on globalThis.
    vi.stubGlobal('window', globalThis);
    fake.events = new Subject<CubeEvent>();
    fake.requestFacelets.mockClear();
    fake.markSolved.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('takes the starting state from the cube, even when scrambled', async () => {
    const { session } = await import('./session');
    const { useApp } = await import('./store');
    await session.connect();
    stickers("R U R' U'");
    expect(sameState(useApp.getState().cube!, applyAlg(SOLVED, "R U R' U'"))).toBe(true);
  });

  it('applies each turn to the tracked cube', async () => {
    const { useApp } = await connected();
    move(R);
    move(U);
    expect(sameState(useApp.getState().cube!, applyAlg(SOLVED, 'R U'))).toBe(true);
    expect(useApp.getState().moves.map((m) => m.text)).toEqual(['U', 'R']);
  });

  it('counts skipped move counter numbers, also across 255 to 0', async () => {
    const { useApp } = await connected();
    move(R, 254);
    move(R, 255);
    move(R, 1); // 0 was skipped
    expect(useApp.getState().stats.counterGaps).toBe(1);
    expect(useApp.getState().moves[0].gapBefore).toBe(1);
  });

  it('checks the stickers 1.2 s after the last turn, and passes when they match', async () => {
    const { useApp } = await connected();
    fake.requestFacelets.mockClear();
    move(R);
    vi.advanceTimersByTime(1100);
    expect(fake.requestFacelets).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(fake.requestFacelets).toHaveBeenCalledTimes(1);
    stickers('R');
    expect(useApp.getState().stats.checksPassed).toBe(1);
    expect(useApp.getState().lastCheck?.ok).toBe(true);
  });

  it('ignores a sticker reply that arrives after another turn', async () => {
    const { useApp } = await connected();
    move(R);
    vi.advanceTimersByTime(1300); // request sent
    move(U); // turned again before the reply came
    stickers('R'); // the late reply, now out of date
    expect(useApp.getState().stats.checksPassed).toBe(0);
    expect(useApp.getState().stats.checksFailed).toBe(0);
  });

  it('on a mismatch, counts a failed check and takes the cube state', async () => {
    const { useApp } = await connected();
    move(R);
    vi.advanceTimersByTime(1300);
    stickers('R U'); // the cube saw a U we never received
    const s = useApp.getState();
    expect(s.stats.checksFailed).toBe(1);
    expect(s.lastCheck?.ok).toBe(false);
    expect(sameState(s.cube!, applyAlg(SOLVED, 'R U'))).toBe(true);
  });

  it('knows how the cube is only once it reported its stickers, also after a reconnect', async () => {
    const { session, useApp } = await connected();
    expect(useApp.getState().cubeRead).toBe(true);
    await session.disconnect();
    await session.connect();
    expect(useApp.getState()).toMatchObject({ status: 'connected', cubeRead: false });
    stickers('R');
    expect(useApp.getState().cubeRead).toBe(true);
  });

  it('a manual reconnect resyncs when the cube differs from what we tracked', async () => {
    const { session, useApp } = await connected();
    const resync = vi.fn();
    session.onResync(resync);
    move(R);
    await session.disconnect();
    await session.connect();
    stickers('R U'); // turned while disconnected
    expect(resync.mock.calls).toEqual([['reconnect']]);
    expect(sameState(useApp.getState().cube!, applyAlg(SOLVED, 'R U'))).toBe(true);
    // Only automatic reconnects are counted.
    expect(useApp.getState().stats.reconnectDiffered).toBe(0);
  });

  it('an automatic reconnect resyncs when the cube differs, a failed check too', async () => {
    const { session, useApp } = await connected();
    const resync = vi.fn();
    session.onResync(resync);
    move(R);
    fake.events.next({ type: 'disconnect' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(useApp.getState().status).toBe('connected');
    stickers('R U'); // turned while disconnected
    expect(resync.mock.calls).toEqual([['reconnect']]);
    expect(useApp.getState().stats.reconnectDiffered).toBe(1);
    move(R);
    vi.advanceTimersByTime(1300);
    stickers('R U R U'); // a turn was lost while connected
    expect(resync.mock.calls).toEqual([['reconnect'], ['check']]);
  });

  it('a manual reconnect does not resync when the cube is as we tracked it', async () => {
    const { session, useApp } = await connected();
    const resync = vi.fn();
    session.onResync(resync);
    move(R);
    await session.disconnect();
    await session.connect();
    stickers('R');
    expect(resync).not.toHaveBeenCalled();
    expect(useApp.getState().stats.reconnectMatched).toBe(0);
  });

  it('the first connect ever does not resync', async () => {
    const { session } = await import('./session');
    const resync = vi.fn();
    session.onResync(resync);
    await session.connect();
    stickers('R U');
    expect(resync).not.toHaveBeenCalled();
  });

  it('My cube is solved tells the cube and sets the tracked state to solved', async () => {
    const { session, useApp } = await connected();
    move(R);
    await session.markSolved();
    expect(fake.markSolved).toHaveBeenCalledTimes(1);
    expect(isSolved(useApp.getState().cube!)).toBe(true);
  });

  it('My cube is solved calls the resync listeners at once, before the cube has answered', async () => {
    const { session } = await connected();
    const resync = vi.fn();
    session.onResync(resync);
    move(R);
    fake.markSolved.mockReturnValueOnce(new Promise(() => {}));
    void session.markSolved();
    expect(resync.mock.calls).toEqual([['marked']]);
  });
});
