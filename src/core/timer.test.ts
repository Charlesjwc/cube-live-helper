import { describe, expect, it } from 'vitest';
import {
  INITIAL_STATE,
  NO_PENALTY,
  addPenalty,
  display,
  formatResult,
  formatTime,
  step,
  type TimerEvent,
  type TimerState,
  type TimerEffect,
} from './timer';

const OFF = { inspection: false };
const ON = { inspection: true };

/** Run events in order and return the final state and every effect. */
function run(events: TimerEvent[], settings = OFF, start: TimerState = INITIAL_STATE) {
  let state = start;
  const effects: TimerEffect[] = [];
  for (const e of events) {
    const r = step(state, e, settings);
    state = r.state;
    if (r.effect) effects.push(r.effect);
  }
  return { state, effects };
}

const down = (now: number): TimerEvent => ({ type: 'spaceDown', now });
const up = (now: number): TimerEvent => ({ type: 'spaceUp', now });
const tick = (now: number): TimerEvent => ({ type: 'tick', now });
const esc = (now: number): TimerEvent => ({ type: 'escape', now });

/** Hold space for 300 ms from `t` and let go: the solve starts at t + 300. */
const startAt = (t: number) => [down(t), tick(t + 300), up(t + 300)];

describe('holding space', () => {
  it('goes back to idle after a 299 ms hold, with no solve', () => {
    const { state, effects } = run([down(0), tick(299), up(299)]);
    expect(state.type).toBe('idle');
    expect(effects).toEqual([]);
  });

  it('starts the solve after a 300 ms hold', () => {
    const { state, effects } = run(startAt(0));
    expect(state.type).toBe('running');
    expect(effects).toEqual([{ type: 'solveStarted', startedAt: 300 }]);
  });
});

describe('stopping', () => {
  it('finishes on space down; the release starts nothing; the next press holds again', () => {
    const { state, effects } = run([...startAt(0), down(12645), up(12700)]);
    expect(state.type).toBe('idle');
    expect(effects[1]).toEqual({
      type: 'solveFinished',
      result: {
        startedAt: 300,
        endedAt: 12645,
        timeMs: 12345,
        inspectionMs: null,
        penalty: NO_PENALTY,
        stoppedBy: 'space',
      },
    });
    expect(effects).toHaveLength(2);
    expect(display(state, 13000).text).toBe('12.34');
    expect(step(state, down(14000), OFF).state.type).toBe('holding');
  });

  it('is in stopping until space comes back up', () => {
    expect(run([...startAt(0), down(5000)]).state.type).toBe('stopping');
  });

  it('finishes with the solving turn time when the cube is solved', () => {
    const { state, effects } = run([...startAt(0), { type: 'cubeSolved', at: 9300 }]);
    expect(state).toMatchObject({ type: 'idle', last: { timeMs: 9000, stoppedBy: 'cube' } });
    expect(effects[1]).toMatchObject({
      type: 'solveFinished',
      result: { endedAt: 9300, timeMs: 9000, stoppedBy: 'cube' },
    });
  });

  it('cancels on Escape while running and keeps the previous result', () => {
    const first = run([...startAt(0), down(10300), up(10400)]).state;
    const { state, effects } = run([...startAt(20000), esc(25000)], OFF, first);
    expect(effects.at(-1)).toEqual({ type: 'solveCancelled' });
    expect(state).toEqual(first);
  });
});

describe('inspection', () => {
  /** Tap space at 0 (inspection starts at 100), then start the solve `at` ms later. */
  const inspectThenStart = (at: number) =>
    run([down(0), up(100), down(100 + at - 300), tick(100 + at), up(100 + at)], ON);

  it('starts on tapping space', () => {
    const { state, effects } = run([down(0), up(100)], ON);
    expect(state).toMatchObject({ type: 'inspecting', inspectionStart: 100 });
    expect(effects).toEqual([{ type: 'inspectionStarted' }]);
  });

  it('gives no penalty when the solve starts at 10 s', () => {
    expect(inspectThenStart(10000).state).toMatchObject({
      type: 'running',
      inspectionMs: 10000,
      penalty: NO_PENALTY,
    });
  });

  it('gives one +2 when the solve starts at 16 s', () => {
    expect(inspectThenStart(16000).state).toMatchObject({
      inspectionMs: 16000,
      penalty: { plus2s: 1, dnf: false },
    });
  });

  it('gives a DNF when the solve starts at 18 s', () => {
    expect(inspectThenStart(18000).state).toMatchObject({
      inspectionMs: 18000,
      penalty: { plus2s: 0, dnf: true },
    });
  });

  it('records inspectionMs in the result', () => {
    const { effects } = run([down(0), up(100), down(5000), tick(5300), up(5300), down(15300)], ON);
    expect(effects.at(-1)).toMatchObject({ result: { inspectionMs: 5200, timeMs: 10000 } });
  });

  it('goes back to inspecting after a too-short hold, countdown still running', () => {
    const { state } = run([down(0), up(100), down(5000), tick(5100), up(5100)], ON);
    expect(state).toMatchObject({ type: 'inspecting', inspectionStart: 100 });
    expect(display(state, 7600).text).toBe('8');
  });
});

describe('display', () => {
  const inspecting: TimerState = { type: 'inspecting', inspectionStart: 0, last: null };

  it('counts down the inspection', () => {
    expect(display(inspecting, 0).text).toBe('15');
    expect(display(inspecting, 7500).text).toBe('8');
    expect(display(inspecting, 14100).text).toBe('1');
    expect(display(inspecting, 15500).text).toBe('+2');
    expect(display(inspecting, 17500).text).toBe('DNF');
  });

  it('calls 8 s and 12 s', () => {
    expect(display(inspecting, 7999).call).toBeNull();
    expect(display(inspecting, 8000).call).toBe('8 s!');
    expect(display(inspecting, 12000).call).toBe('12 s!');
    expect(display(inspecting, 15500).call).toBeNull();
  });

  it('is red while holding and green when ready', () => {
    const holding = run([down(0)]).state;
    expect(display(holding, 100)).toEqual({ text: '0.00', color: 'red', call: null });
    const ready = run([down(0), tick(300)]).state;
    expect(display(ready, 300)).toEqual({ text: '0.00', color: 'green', call: null });
  });

  it('shows the countdown while holding during inspection', () => {
    const { state } = run([down(0), up(0), down(7000)], ON);
    expect(display(state, 7500)).toMatchObject({ text: '8', color: 'red' });
  });

  it('shows 15 when armed and the running time while running', () => {
    expect(display(run([down(0)], ON).state, 50).text).toBe('15');
    expect(display(run(startAt(0)).state, 62645).text).toBe('1:02.34');
  });
});

describe('formatting', () => {
  it('formats times in hundredths, rounded down', () => {
    expect(formatTime(0)).toBe('0.00');
    expect(formatTime(12345)).toBe('12.34');
    expect(formatTime(62345)).toBe('1:02.34');
  });

  it('formats results with penalties', () => {
    expect(formatResult(12340, NO_PENALTY)).toBe('12.34');
    expect(formatResult(12340, { plus2s: 1, dnf: false })).toBe('14.34+');
    expect(formatResult(12340, { plus2s: 2, dnf: false })).toBe('16.34+4');
    expect(formatResult(12340, { plus2s: 0, dnf: true })).toBe('DNF(12.34)');
  });

  it('adds penalties up as WCA does', () => {
    const plus2 = { plus2s: 1, dnf: false };
    expect(addPenalty(plus2, plus2)).toEqual({ plus2s: 2, dnf: false });
    expect(addPenalty(plus2, { plus2s: 0, dnf: true })).toEqual({ plus2s: 1, dnf: true });
  });
});
