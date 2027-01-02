import { describe, expect, it } from 'vitest';
import {
  INITIAL_STATE,
  NO_PENALTY,
  addPenalty,
  beepsDue,
  display,
  formatResult,
  formatTime,
  step,
  type TimerEvent,
  type TimerSettings,
  type TimerState,
  type TimerEffect,
} from './timer';

const OFF: TimerSettings = { inspection: false, start: 'hold', stop: 'solved' };
const ON: TimerSettings = { ...OFF, inspection: true };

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

  it('goes back to inspecting after a too-short hold, inspection still running', () => {
    const { state } = run([down(0), up(100), down(5000), tick(5100), up(5100)], ON);
    expect(state).toMatchObject({ type: 'inspecting', inspectionStart: 100 });
    expect(display(state, 7600).inspection!.seconds).toBe(7);
  });
});

const turn = (at: number): TimerEvent => ({ type: 'turn', at });
const solved = (at: number): TimerEvent => ({ type: 'cubeSolved', at });
const lost: TimerEvent = { type: 'cubeLost' };
const DNF = { plus2s: 0, dnf: true };

describe('starting with a tap', () => {
  const TAP: TimerSettings = { ...OFF, start: 'tap' };
  const TAP_INSPECTION: TimerSettings = { ...TAP, inspection: true };

  it('gets ready on space down, and starts at the first turn', () => {
    const ready = run([down(0)], TAP);
    expect(ready).toEqual({
      state: { type: 'tapped', inspectionStart: null, turned: false, last: null },
      effects: [],
    });
    expect(display(ready.state, 5000)).toEqual({ text: '0.00', hold: 'tapped', inspection: null });
    // Letting go, waiting and a second press do nothing.
    expect(run([up(50), tick(900), down(1000), up(1050)], TAP, ready.state)).toEqual(ready);
    expect(run([up(50), turn(4000)], TAP, ready.state)).toEqual({
      state: {
        type: 'running',
        startedAt: 4000,
        inspectionMs: null,
        penalty: NO_PENALTY,
        last: null,
      },
      effects: [{ type: 'solveStarted', startedAt: 4000 }],
    });
  });

  it('goes back to idle on Escape and when the cube is lost', () => {
    expect(run([down(0), up(50), esc(100)], TAP).state).toEqual(INITIAL_STATE);
    expect(run([down(0), up(50), lost, turn(100)], TAP).state).toEqual(INITIAL_STATE);
  });

  it('starts inspection with the first tap and gets ready with the second', () => {
    const events = [down(0), up(100), down(5000), up(5050)];
    const { state } = run(events, TAP_INSPECTION);
    expect(state).toMatchObject({ type: 'tapped', inspectionStart: 100, turned: false });
    // The band goes on counting.
    expect(display(state, 9100).inspection).toEqual({ seconds: 9, left: 6, phase: 'eight' });
    expect(run([...events, turn(10100)], TAP_INSPECTION).state).toMatchObject({
      type: 'running',
      startedAt: 10100,
      inspectionMs: 10000,
      penalty: NO_PENALTY,
    });
    expect(run([...events, esc(6000)], TAP_INSPECTION).state).toEqual(INITIAL_STATE);
  });

  it('goes back to inspection when the cube is lost', () => {
    const { state } = run([down(0), up(100), turn(200), down(5000), lost], TAP_INSPECTION);
    expect(state).toEqual({ type: 'inspecting', inspectionStart: 100, turned: true, last: null });
  });

  it('ends inspection at the turn, with its +2 or DNF', () => {
    const startAfter = (ms: number) =>
      run([down(0), up(100), down(5000), up(5050), turn(100 + ms)], TAP_INSPECTION).state;
    expect(startAfter(16000)).toMatchObject({ penalty: { plus2s: 1, dnf: false } });
    expect(startAfter(18000)).toMatchObject({ penalty: DNF });
  });
});

describe('turning the cube during inspection', () => {
  const inspecting = [down(0), up(100)];
  const start = [down(5000), tick(5300), up(5300)];

  it.each([
    ['while looking', [...inspecting, turn(300), ...start]],
    ['while holding', [...inspecting, down(5000), turn(5100), tick(5300), up(5300)]],
    ['when ready to let go', [...inspecting, down(5000), tick(5300), turn(5350), up(5400)]],
    ['in a hold that was too short', [...inspecting, down(200), turn(250), up(300), ...start]],
  ])('is a DNF %s', (_, events) => {
    const { state } = run(events, ON);
    expect(state).toMatchObject({ type: 'running', penalty: DNF });
  });

  it('is a DNF before a tap start, and with a late start', () => {
    const events = [...inspecting, turn(300), down(5000), up(5050)];
    const tap: TimerSettings = { ...ON, start: 'tap' };
    expect(run([...events, turn(6000)], tap).state).toMatchObject({ penalty: DNF });
    expect(run([...events, turn(16100)], tap).state).toMatchObject({ penalty: { dnf: true } });
  });

  it('shows on the band from then on', () => {
    const { state } = run([...inspecting, turn(300)], ON);
    expect(display(state, 9100).inspection).toEqual({ seconds: 9, left: 6, phase: 'turned' });
    expect(display(state, 18100).inspection!.phase).toBe('turned');
  });

  it('does nothing before the inspection, without one, and during a solve', () => {
    expect(run([turn(0), down(10), turn(20), up(100)], ON).state).toMatchObject({ turned: false });
    expect(run([down(0), turn(100), tick(300), turn(320), up(350), turn(400)]).state).toMatchObject(
      { type: 'running', startedAt: 350, penalty: NO_PENALTY },
    );
  });
});

describe('stopping only with space', () => {
  const inspect = [down(0), up(100)];
  const combinations: [string, TimerSettings, TimerEvent[]][] = [
    ['hold', { ...OFF, stop: 'space' }, startAt(9700)],
    ['tap', { ...OFF, start: 'tap', stop: 'space' }, [down(0), up(50), turn(10000)]],
    ['hold after inspection', { ...ON, stop: 'space' }, [...inspect, ...startAt(9700)]],
    [
      'tap after inspection',
      { ...ON, start: 'tap', stop: 'space' },
      [...inspect, down(5000), up(5050), turn(10000)],
    ],
  ];

  it.each(combinations)('goes on when the cube is solved: %s', (_, settings, start) => {
    const going = run([...start, solved(15000)], settings);
    expect(going.state.type).toBe('running');
    const { state, effects } = run([down(16000)], settings, going.state);
    expect(state.type).toBe('stopping');
    expect(effects).toMatchObject([
      { type: 'solveFinished', result: { timeMs: 6000, stoppedBy: 'space' } },
    ]);
    // Without that setting, the same solve stops when the cube is solved.
    const atOnce = run([...start, solved(15000)], { ...settings, stop: 'solved' }).state;
    expect(atOnce).toMatchObject({ type: 'idle', last: { timeMs: 5000, stoppedBy: 'cube' } });
  });

  it('still stops when you say the cube is solved', () => {
    const event: TimerEvent = { type: 'cubeSolved', at: 9300, marked: true };
    const { state } = run([...startAt(0), event], { ...OFF, stop: 'space' });
    expect(state).toMatchObject({ type: 'idle', last: { timeMs: 9000 } });
  });
});

describe('display', () => {
  const common = { inspectionStart: 0, turned: false, last: null };
  const states: TimerState[] = [
    { type: 'inspecting', ...common },
    { type: 'holding', since: 0, ...common },
    { type: 'ready', since: 0, ...common },
    { type: 'tapped', ...common },
  ];

  it.each([
    [0, 0, 15, 'look'],
    [7990, 7, 8, 'look'],
    [8000, 8, 7, 'eight'],
    [11990, 11, 4, 'eight'],
    [12000, 12, 3, 'twelve'],
    [14990, 14, 1, 'twelve'],
    [15000, 15, 0, 'twelve'],
    [15010, 15, 0, 'plus2'],
    [16990, 16, 0, 'plus2'],
    [17000, 17, 0, 'plus2'],
    [17010, 17, 0, 'dnf'],
  ])('at %i ms of inspection: %i s, %i left, %s', (now, seconds, left, phase) => {
    const inspection = { seconds, left, phase };
    expect(states.map((state) => display(state, now))).toEqual([
      { text: '', hold: 'none', inspection },
      { text: '', hold: 'holding', inspection },
      { text: '', hold: 'ready', inspection },
      { text: '', hold: 'tapped', inspection },
    ]);
  });

  it('is armed before space is let go', () => {
    expect(display(run([down(0)], ON).state, 5000)).toEqual({
      text: '',
      hold: 'none',
      inspection: { seconds: 0, left: 15, phase: 'armed' },
    });
  });

  it('says holding and then ready without inspection', () => {
    const holding = run([down(0)]).state;
    expect(display(holding, 100)).toEqual({ text: '0.00', hold: 'holding', inspection: null });
    const ready = run([down(0), tick(300)]).state;
    expect(display(ready, 300)).toEqual({ text: '0.00', hold: 'ready', inspection: null });
  });

  it('shows the running time', () => {
    expect(display(run(startAt(0)).state, 62645).text).toBe('1:02.34');
  });
});

describe('beeps', () => {
  /** The beeps of a solve with one tick every 100 ms, as [time, beeps]. */
  const beeps = (events: TimerEvent[], until = 20000, settings = ON) => {
    const heard: number[][] = [];
    let state = INITIAL_STATE;
    for (let now = 0; now <= until; now += 100) {
      const due = events.filter((e) => 'now' in e && e.now === now);
      for (const e of [...due, tick(now)]) state = step(state, e, settings).state;
      const n = beepsDue(state, now - 100, now);
      if (n > 0) heard.push([now, n]);
    }
    return heard;
  };
  const inspect = [down(1000), up(1000)];
  const both = [
    [9000, 1],
    [13000, 2],
  ];

  it('come once at 8 seconds and twice at 12', () => {
    expect(beeps(inspect)).toEqual(both);
  });

  it('come when space is held, tapped or the cube was turned too', () => {
    expect(beeps([...inspect, down(8900)])).toEqual(both);
    expect(beeps([...inspect, down(2000)], 20000, { ...ON, start: 'tap' })).toEqual(both);
    const { state } = run([...inspect, { type: 'turn', at: 2000 }], ON);
    expect(beepsDue(state, 8999, 9000)).toBe(1);
  });

  it('do not come after you start or cancel, or without inspection', () => {
    expect(beeps([...inspect, down(5000), up(5400)])).toEqual([]);
    expect(beeps([...inspect, esc(10000)])).toEqual([[9000, 1]]);
    expect(beeps([down(1000)], 20000, OFF)).toEqual([]);
  });

  it('are those of the latest warning after a long gap, and none past 15 seconds', () => {
    const { state } = run(inspect, ON);
    expect(beepsDue(state, 2000, 14000)).toBe(2);
    expect(beepsDue(state, 2000, 17000)).toBe(0);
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
