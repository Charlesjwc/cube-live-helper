/**
 * The timer's rules as a state machine (csTimer style, docs/CUBE_LOGIC.md section 7).
 *
 * The timer is always in exactly one state. Each event (space down, space up, Escape, a clock
 * tick, a turn, the cube solved) moves it to the next state by a fixed rule in `step`. The page only
 * feeds events in and draws what `display` says, so the tests can drive the timer with made-up
 * key presses and times. All times are ms on one clock (the page uses performance.now()).
 */

/** Hold space this long before the timer is ready. */
const HOLD_MS = 300;
/** Inspection time; starting later than this gives +2. */
const INSPECTION_MS = 15000;
/** Starting later than this after inspection began is a DNF. */
const DNF_AFTER_MS = 17000;
/** When the "8 seconds" and "12 seconds" calls start, measured from the start of inspection. */
const CALL_8_MS = 8000;
const CALL_12_MS = 12000;

/**
 * Penalties follow WCA rules: they add up, so an inspection +2 and a space-stop +2 make +4,
 * and a DNF beats any +2s.
 */
export interface Penalty {
  plus2s: number;
  dnf: boolean;
}

export const NO_PENALTY: Penalty = { plus2s: 0, dnf: false };

export function addPenalty(a: Penalty, b: Penalty): Penalty {
  return { plus2s: a.plus2s + b.plus2s, dnf: a.dnf || b.dnf };
}

/** One finished solve. `timeMs` = `endedAt - startedAt`, without the penalty. */
export interface Result {
  startedAt: number;
  endedAt: number;
  timeMs: number;
  inspectionMs: number | null;
  penalty: Penalty;
  stoppedBy: 'space' | 'cube';
}

interface BeforeStart {
  inspectionStart: number | null;
  /** The cube was turned during inspection: a DNF. */
  turned: boolean;
  last: Result | null;
}

// Every state carries `last` (the previous result), so a cancelled solve can go back to showing
// it.
export type TimerState =
  | { type: 'idle'; last: Result | null }
  | { type: 'inspectArmed'; last: Result | null }
  | { type: 'inspecting'; inspectionStart: number; turned: boolean; last: Result | null }
  | ({ type: 'holding' | 'ready'; since: number } & BeforeStart)
  // Space was tapped: the next turn starts the solve.
  | ({ type: 'tapped' } & BeforeStart)
  | {
      type: 'running';
      startedAt: number;
      inspectionMs: number | null;
      penalty: Penalty;
      last: Result | null;
    }
  | { type: 'stopping'; last: Result | null };

export const INITIAL_STATE: TimerState = { type: 'idle', last: null };

export type TimerEvent =
  | { type: 'spaceDown'; now: number }
  | { type: 'spaceUp'; now: number }
  | { type: 'escape'; now: number }
  | { type: 'tick'; now: number }
  /** One turn of the cube. A resync is not a turn. */
  | { type: 'turn'; at: number }
  /** The cube disconnected. */
  | { type: 'cubeLost' }
  /** `marked`: you said so yourself, which always stops the timer. */
  | { type: 'cubeSolved'; at: number; marked?: boolean };

/** What the page should do after a step, if anything. */
export type TimerEffect =
  | null
  | { type: 'inspectionStarted' }
  | { type: 'solveStarted'; startedAt: number }
  | { type: 'solveFinished'; result: Result }
  | { type: 'solveCancelled' };

/** How the solve starts: hold space and let go, or tap it and turn the cube. */
export type StartWay = 'hold' | 'tap';
/** What stops the timer: the turn that solves the cube, or only space. */
export type StopWay = 'solved' | 'space';

export interface TimerSettings {
  inspection: boolean;
  start: StartWay;
  stop: StopWay;
}

export interface StepResult {
  state: TimerState;
  effect: TimerEffect;
}

/** Start the solve at `at`, with the penalties of the inspection. */
function startSolve(state: BeforeStart, at: number): StepResult {
  const inspectionMs = state.inspectionStart === null ? null : at - state.inspectionStart;
  let penalty = inspectionMs === null ? NO_PENALTY : inspectionPenalty(inspectionMs);
  if (state.turned) penalty = addPenalty(penalty, { plus2s: 0, dnf: true });
  return {
    state: { type: 'running', startedAt: at, inspectionMs, penalty, last: state.last },
    effect: { type: 'solveStarted', startedAt: at },
  };
}

/** Back to inspection, or to idle when there was none. */
function stepBack({ inspectionStart, turned, last }: BeforeStart): StepResult {
  if (inspectionStart === null) return { state: { type: 'idle', last }, effect: null };
  return { state: { type: 'inspecting', inspectionStart, turned, last }, effect: null };
}

/** The inspection penalty for starting the solve `inspectionMs` after inspection began. */
function inspectionPenalty(inspectionMs: number): Penalty {
  if (inspectionMs > DNF_AFTER_MS) return { plus2s: 0, dnf: true };
  if (inspectionMs > INSPECTION_MS) return { plus2s: 1, dnf: false };
  return NO_PENALTY;
}

/** Move the timer on by one event. Any event not listed for a state changes nothing. */
export function step(state: TimerState, event: TimerEvent, settings: TimerSettings): StepResult {
  const same: StepResult = { state, effect: null };
  const { last } = state;

  // Escape cancels inspection, a hold or a running solve, and goes back to the last result.
  if (event.type === 'escape') {
    switch (state.type) {
      case 'inspectArmed':
        return { state: { type: 'idle', last }, effect: null };
      case 'inspecting':
      case 'holding':
      case 'ready':
      case 'tapped':
      case 'running':
        return { state: { type: 'idle', last }, effect: { type: 'solveCancelled' } };
      default:
        return same;
    }
  }

  switch (state.type) {
    case 'idle':
      if (event.type === 'spaceDown') {
        if (settings.inspection) return { state: { type: 'inspectArmed', last }, effect: null };
        const before = { inspectionStart: null, turned: false, last };
        if (settings.start === 'tap') return { state: { type: 'tapped', ...before }, effect: null };
        return { state: { type: 'holding', since: event.now, ...before }, effect: null };
      }
      return same;

    case 'inspectArmed':
      if (event.type === 'spaceUp') {
        return {
          state: { type: 'inspecting', inspectionStart: event.now, turned: false, last },
          effect: { type: 'inspectionStarted' },
        };
      }
      return same;

    case 'inspecting':
      if (event.type === 'spaceDown') {
        if (settings.start === 'tap') return { state: { ...state, type: 'tapped' }, effect: null };
        return { state: { ...state, type: 'holding', since: event.now }, effect: null };
      }
      if (event.type === 'turn') return { state: { ...state, turned: true }, effect: null };
      return same;

    case 'holding':
      if (event.type === 'tick' && event.now - state.since >= HOLD_MS) {
        return { state: { ...state, type: 'ready' }, effect: null };
      }
      // Let go too early: back to where the hold started.
      if (event.type === 'spaceUp') return stepBack(state);
      if (event.type === 'turn' && state.inspectionStart !== null) {
        return { state: { ...state, turned: true }, effect: null };
      }
      return same;

    case 'ready':
      if (event.type === 'spaceUp') return startSolve(state, event.now);
      if (event.type === 'turn' && state.inspectionStart !== null) {
        return { state: { ...state, turned: true }, effect: null };
      }
      return same;

    case 'tapped':
      if (event.type === 'turn') return startSolve(state, event.at);
      // Without the cube there is no turn to start on.
      if (event.type === 'cubeLost') return stepBack(state);
      return same;

    case 'running': {
      const finish = (endedAt: number, stoppedBy: Result['stoppedBy']): Result => ({
        startedAt: state.startedAt,
        endedAt,
        timeMs: endedAt - state.startedAt,
        inspectionMs: state.inspectionMs,
        penalty: state.penalty,
        stoppedBy,
      });
      if (event.type === 'spaceDown') {
        const result = finish(event.now, 'space');
        // Wait for the space bar to come back up, so that releasing it starts nothing.
        return {
          state: { type: 'stopping', last: result },
          effect: { type: 'solveFinished', result },
        };
      }
      if (event.type === 'cubeSolved' && (settings.stop === 'solved' || event.marked)) {
        const result = finish(event.at, 'cube');
        return {
          state: { type: 'idle', last: result },
          effect: { type: 'solveFinished', result },
        };
      }
      return same;
    }

    case 'stopping':
      if (event.type === 'spaceUp') return { state: { type: 'idle', last }, effect: null };
      return same;
  }
}

/**
 * Where the inspection is: `armed` before space is let go, `look` until the 8 s call, then the two
 * calls, the +2 and the DNF. `turned` from the moment you turned the cube: a DNF too.
 */
export type InspectionPhase = 'armed' | 'look' | 'eight' | 'twelve' | 'plus2' | 'dnf' | 'turned';

export interface InspectionDisplay {
  /** Whole seconds used. */
  seconds: number;
  /** Seconds left before the +2, rounded up. */
  left: number;
  phase: InspectionPhase;
}

export interface TimerDisplay {
  /** The digits; empty during inspection. */
  text: string;
  /** Whether space is held to start, and long enough, or was tapped. */
  hold: 'none' | 'holding' | 'ready' | 'tapped';
  inspection: InspectionDisplay | null;
}

/** What the timer shows at time `now`. The page picks the words and colors. */
export function display(state: TimerState, now: number): TimerDisplay {
  switch (state.type) {
    case 'idle':
    case 'stopping':
      return { text: lastText(state.last), hold: 'none', inspection: null };
    case 'inspectArmed':
      return { text: '', hold: 'none', inspection: inspectionDisplay(0, 'armed') };
    case 'inspecting':
    case 'holding':
    case 'ready':
    case 'tapped': {
      const hold = state.type === 'inspecting' ? 'none' : state.type;
      if (state.inspectionStart === null) return { text: '0.00', hold, inspection: null };
      const used = now - state.inspectionStart;
      const phase = state.turned ? 'turned' : inspectionPhase(used);
      return { text: '', hold, inspection: inspectionDisplay(used, phase) };
    }
    case 'running':
      return { text: formatTime(now - state.startedAt), hold: 'none', inspection: null };
  }
}

function inspectionDisplay(used: number, phase: InspectionPhase): InspectionDisplay {
  return {
    seconds: Math.floor(used / 1000),
    left: Math.max(0, Math.ceil((INSPECTION_MS - used) / 1000)),
    phase,
  };
}

/** Exactly 15 s is still no penalty, and exactly 17 s is still +2. */
function inspectionPhase(used: number): InspectionPhase {
  if (used > DNF_AFTER_MS) return 'dnf';
  if (used > INSPECTION_MS) return 'plus2';
  if (used >= CALL_12_MS) return 'twelve';
  if (used >= CALL_8_MS) return 'eight';
  return 'look';
}

/** How many beeps each warning has. */
const BEEPS: Partial<Record<InspectionPhase, number>> = { eight: 1, twelve: 2 };

/** How many beeps are due when the clock goes from `from` to `to`: those of a warning that starts. */
export function beepsDue(state: TimerState, from: number, to: number): number {
  if (!('inspectionStart' in state) || state.inspectionStart === null) return 0;
  const phase = inspectionPhase(to - state.inspectionStart);
  return phase === inspectionPhase(from - state.inspectionStart) ? 0 : (BEEPS[phase] ?? 0);
}

function lastText(last: Result | null): string {
  return last ? formatResult(last.timeMs, last.penalty) : '0.00';
}

/** A time in hundredths, rounded down as WCA does: 12.34, or 1:02.34 from one minute. */
export function formatTime(ms: number): string {
  const hundredths = Math.floor(Math.max(0, ms) / 10);
  const minutes = Math.floor(hundredths / 6000);
  const seconds = Math.floor((hundredths % 6000) / 100);
  const fraction = String(hundredths % 100).padStart(2, '0');
  if (minutes === 0) return `${seconds}.${fraction}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${fraction}`;
}

/**
 * A time with its penalty, csTimer style: 12.34, 14.34+ (one +2, 2 s added), 16.34+4 (two),
 * DNF(12.34) (the raw time).
 */
export function formatResult(timeMs: number, penalty: Penalty): string {
  if (penalty.dnf) return `DNF(${formatTime(timeMs)})`;
  const n = penalty.plus2s;
  if (n === 0) return formatTime(timeMs);
  return formatTime(timeMs + 2000 * n) + (n === 1 ? '+' : `+${2 * n}`);
}
