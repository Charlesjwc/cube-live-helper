import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { SOLVED, applyTurn, toFacelets, type CubeState, type FaceTurn } from '../core/cube';
import { LL_FRAMES, invertTurns, parseAlg } from '../core/moves';
import type { CubeConnection, CubeEvent } from '../device/types';

// "Start this step over", with a fake cube.

let events = new Subject<CubeEvent>();

vi.mock('../device/connect', () => ({
  connectCube: async (): Promise<CubeConnection> => ({
    library: 'demo',
    deviceName: 'Fake cube',
    mac: '',
    events$: events.asObservable(),
    requestFacelets: async () => {},
    requestBattery: async () => {},
    markSolved: async () => {},
    disconnect: async () => {},
  }),
}));

/** The turns the cube reports for an algorithm held with green in front. */
const turnsOf = (alg: string) => parseAlg(alg, LL_FRAMES[0]).steps.flatMap((s) => s.turns);
const SUNE = algorithmFor('oll-corners', 'Sune').alg;

/** Connect a cube in the Sune case, with the helper running. */
async function setUp() {
  const { session } = await import('./session');
  const { restartHelper, startHelperController } = await import('./helperController');
  const { useHelper } = await import('./helperStore');
  const stop = startHelperController();
  await session.connect();
  const start: CubeState = invertTurns(turnsOf(SUNE)).reduce(applyTurn, SOLVED);
  events.next({ type: 'facelets', facelets: toFacelets(start) });
  expect(useHelper.getState().tracker).toMatchObject({
    kind: 'ready',
    algorithm: { name: 'Sune' },
  });
  const play = (turns: FaceTurn[]) =>
    turns.forEach((turn) => events.next({ type: 'move', turn, hostTime: 0, cubeTime: null }));
  return { play, restartHelper, helper: () => useHelper.getState(), stop };
}

describe('restartHelper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    events = new Subject<CubeEvent>();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('recognizes the case again after wrong turns in the last layer', async () => {
    const { play, restartHelper, helper, stop } = await setUp();
    // One turn in, then back out with the U turn in between: a wrong turn, F2L still done.
    play(turnsOf("R U U' R' U"));
    restartHelper();
    expect(helper().tracker).toMatchObject({ kind: 'ready', wrong: null });
    expect(helper().f2l.kind).toBe('done');
    stop();
  });

  it('goes back to F2L when the turns broke a pair', async () => {
    const { play, restartHelper, helper, stop } = await setUp();
    play(turnsOf("R U R'"));
    expect(helper().tracker.kind).toBe('following');
    restartHelper();
    expect(helper().tracker.kind).toBe('idle');
    expect(helper().f2l.kind).toBe('ready');
    expect(helper().cross.kind).not.toBe('cross');
    stop();
  });

  it('goes back to the cross when the turns broke it', async () => {
    const { play, restartHelper, helper, stop } = await setUp();
    play(turnsOf('R U F'));
    expect(helper().tracker).toMatchObject({ kind: 'following' });
    restartHelper();
    expect(helper().tracker.kind).toBe('idle');
    expect(helper().f2l.kind).toBe('idle');
    expect(helper().cross.kind).toBe('cross');
    stop();
  });
});
