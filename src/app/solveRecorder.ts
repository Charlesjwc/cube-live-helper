import { SOLVED, formatFaceTurn, isSolved, toFacelets, type CubeState } from '../core/cube';
import { STAGES, stagesDone, turnsFromSolved } from '../core/stages';
import { NO_PENALTY, addPenalty, type Penalty, type Result } from '../core/timer';
import {
  computeSplits,
  computeSubSplits,
  fitTimes,
  isSkip,
  stageTime,
  type Splits,
  type SubSplits,
  type TimedTurn,
} from '../core/timing';
import { COLOR_NAMES } from '../core/moves';
import { PAUSE_RESTART_MS } from '../core/follow';
import {
  pauseTracker,
  startTracker,
  trackTurn,
  type LookEvent,
  type Tracker,
} from '../core/tracker';
import type { SavedLook, SavedSolve } from '../data/solve';
import type { TurnEvent } from './session';
import { pllTurns } from './solveFacts';

/** What the recorder adds to a saved solve when the cube was followed. */
export type CubeFields = Pick<
  SavedSolve,
  | 'cubeConnected'
  | 'startFacelets'
  | 'resynced'
  | 'turns'
  | 'splits'
  | 'timeMs'
  | 'penalty'
  | 'lastLayer'
>;

/** The stages so far, for the screen. */
interface LiveSplits {
  splits: Splits;
  /** The pairs and OLL steps; null after a resync. */
  subSplits: SubSplits | null;
  /** The U turn of a PLL that only needed that; otherwise empty. */
  pllTurn: string;
}

/**
 * Records one solve from the cube: every turn between the start and the stop, with its times
 * and how many stages were done after it. From that it gives the live splits, tells when the
 * cube is solved, and at the end the turns, corrected splits and the space-stop penalty.
 */
export class SolveRecorder {
  private startedAt = 0;
  /** The first turn started the timer: it is at 0. */
  private startedByTurn = false;
  private startState: CubeState | null = null;
  private startDone = 0;
  private turns: (TimedTurn & { done: number; state: CubeState })[] = [];
  private resynced = false;
  /**
   * How many turns there were when a resync found the cube solved: the solving turn itself was never
   * recorded. Null when that didn't happen.
   */
  private solvedByResync: number | null = null;
  /**
   * Our own last-layer tracker (core/tracker.ts), so the looks line up exactly with the turns
   * recorded here. It is pure, so it gives the same answers as the helper's.
   */
  private tracker: Tracker = startTracker(null);
  /** Finished looks, and the one still open. */
  private looks: SavedLook[] = [];
  private openLook: SavedLook | null = null;
  /** The previous turn's time and state, for the pause that starts an off look over. */
  private previous: { hostTime: number | null; state: CubeState } | null = null;

  /** True between a start with the cube and the end of that solve. */
  get recording(): boolean {
    return this.startState !== null;
  }

  /**
   * The timer started. Records only when the cube is connected, its state is known and it isn't
   * solved; otherwise the solve is timed without the cube. When a turn started the timer, `state` is
   * the cube before it, and that turn comes next. Returns the splits before the first turn, or null
   * when it doesn't record.
   */
  start(
    startedAt: number,
    connected: boolean,
    state: CubeState | null,
    startedByTurn = false,
  ): LiveSplits | null {
    this.stop();
    if (!connected || state === null || isSolved(state)) return null;
    this.startedAt = startedAt;
    this.startedByTurn = startedByTurn;
    this.startState = state;
    this.startDone = stagesDone(state);
    this.restartTracker(state, -1);
    return this.live();
  }

  /** Forget the solve (cancelled or finished). */
  stop(): void {
    this.startState = null;
    this.turns = [];
    this.resynced = false;
    this.solvedByResync = null;
    this.tracker = startTracker(null);
    this.looks = [];
    this.openLook = null;
    this.previous = null;
  }

  /**
   * A turn while the solve runs. Returns the live splits, and the time of this turn if it solved the
   * cube (to stop the timer), else null.
   */
  turn(info: TurnEvent): (LiveSplits & { solvedAt: number | null }) | null {
    if (!this.recording || info.state === null) return null;
    // Turns after the cube was solved, before you press space, are no part of the last layer.
    const wasSolved = this.solvedByResync !== null || this.turns.some((t) => t.done === 4);
    if (!wasSolved) this.pauseBefore(info);
    this.previous = { hostTime: info.hostTime, state: info.state };
    const done = stagesDone(info.state);
    const { turn, hostTime, cubeTime, state } = info;
    this.turns.push({ turn, hostTime, cubeTime, state, done });
    try {
      if (!wasSolved) {
        const tracked = trackTurn(this.tracker, info.turn, info.state);
        this.tracker = tracked.tracker;
        this.addLookEvents(tracked.events, this.turns.length - 1);
      }
    } catch (err) {
      // The looks are extra: never let them stop the timing. Stop following the last layer
      // for the rest of this solve.
      console.error('Following the last layer failed', err);
      this.closeOpenLook();
      this.tracker = startTracker(null);
    }
    const solvedAt = done === 4 ? (info.hostTime ?? performance.now()) : null;
    return { ...this.live(), solvedAt };
  }

  /** The splits so far. */
  live(): LiveSplits {
    const times = this.times();
    const splits = this.splits(times);
    const { pll } = splits;
    const turns = this.turns.map((t) => t.turn);
    const uTurn = pll?.moves === 1 && isSkip('pll', stageTime(splits, 'pll'), pll, this.resynced);
    return {
      splits,
      subSplits: this.subSplits(times),
      pllTurn: uTurn ? pllTurns(this.startState!, turns) : '',
    };
  }

  /**
   * The cube's stickers disagreed with our state and its state (`state`) was taken. If that
   * state is solved (a lost turn on the final move), returns the time to stop the timer at: the
   * last recorded turn's time, or the start if no turn was recorded. Otherwise null, and always
   * null with `stopIfSolved` off (more than the last turn may be missing).
   */
  resync(state: CubeState | null, stopIfSolved = true): number | null {
    if (!this.recording) return null;
    this.resynced = true;
    // A fresh tracker is never off, so a pause just after a resync has nothing to start over.
    this.previous = null;
    // The looks restart from the cube's state: the open one is kept as never reached.
    this.closeOpenLook();
    this.restartTracker(state, this.turns.length - 1);
    if (!stopIfSolved || state === null || !isSolved(state)) return null;
    this.solvedByResync = this.turns.length;
    return this.lastTurnAt() ?? this.startedAt;
  }

  /** The time of the last recorded turn, or null without one. */
  private lastTurnAt(): number | null {
    const last = this.turns.at(-1);
    return last ? (last.hostTime ?? fitTimes(this.turns).at(-1)!) : null;
  }

  /**
   * You said the cube is solved, at `now`. Returns the time to stop the timer at: the last recorded
   * turn's time, as after a failed check, or `now` if no turn was recorded. Unlike there, more than
   * the last turn may be missing, so the stages never reached stay empty. When we already saw the
   * cube solved (the timer only stops with space), nothing was missed and only the time is given.
   */
  markSolved(now: number): number {
    const seenSolved = this.turns.at(-1)?.done === 4 || this.solvedByResync === this.turns.length;
    if (!seenSolved) {
      this.resync(SOLVED);
      this.solvedByResync = null;
    }
    return this.lastTurnAt() ?? now;
  }

  /**
   * The solve finished. `stateAtStop` is our tracked state at that moment, for the space-stop
   * penalty. Returns the fields to save, or null when the cube wasn't followed.
   */
  finish(result: Result, stateAtStop: CubeState | null): CubeFields | null {
    if (!this.recording) return null;
    const times = this.times();
    let timeMs = result.timeMs;
    let penalty: Penalty = result.penalty;
    if (result.stoppedBy === 'cube' && times.length > 0) {
      // The corrected time of the solving turn is more exact than the keyboard's.
      timeMs = times[times.length - 1];
    } else if (result.stoppedBy === 'space') {
      penalty = addPenalty(penalty, spaceStopPenalty(stateAtStop));
    }
    const splits = this.splits(times);
    // The last step ends when you press space, also when the cube was solved before that.
    if (result.stoppedBy === 'space' && splits.pll) splits.pll = { ...splits.pll, at: timeMs };
    const fields: CubeFields = {
      cubeConnected: true,
      startFacelets: toFacelets(this.startState!),
      resynced: this.resynced,
      turns: this.turns.map((t, i) => ({ turn: formatFaceTurn(t.turn), at: times[i] })),
      splits,
      timeMs,
      penalty,
      lastLayer: this.finishLooks(),
    };
    this.stop();
    return fields;
  }

  /**
   * As on the screen: when this turn came PAUSE_RESTART_MS or more after the previous one, an
   * off look ends and the tracker starts over from the previous turn's state, its events at the
   * previous turn's index.
   */
  private pauseBefore(info: TurnEvent): void {
    const prev = this.previous;
    if (prev === null || prev.hostTime === null || info.hostTime === null) return;
    if (info.hostTime - prev.hostTime < PAUSE_RESTART_MS) return;
    try {
      const paused = pauseTracker(this.tracker, prev.state);
      this.tracker = paused.tracker;
      this.addLookEvents(paused.events, this.turns.length - 1);
    } catch (err) {
      console.error('Starting the last layer over after a pause failed', err);
      this.closeOpenLook();
      this.tracker = startTracker(null);
    }
  }

  /**
   * Start the tracker from a state (timer start or resync). If that state is already a
   * last-layer case, its look opens here, at `index` (-1 = at the start).
   */
  private restartTracker(state: CubeState | null, index: number): void {
    this.tracker = startTracker(state);
    if (this.tracker.kind === 'ready' && 'name' in this.tracker.rec) {
      const { step, name } = this.tracker.rec;
      this.addLookEvents([{ type: 'look-start', step, name }], index);
    }
  }

  /** Turn the tracker's look events after turn `index` into saved looks. */
  private addLookEvents(events: LookEvent[], index: number): void {
    for (const e of events) {
      if (e.type === 'look-start') {
        this.closeOpenLook();
        this.openLook = {
          step: e.step,
          name: e.name,
          front: null,
          startTurn: index,
          endTurn: null,
          wrongTurns: 0,
          followed: false,
        };
      } else if (this.openLook && e.type === 'look-frame') {
        this.openLook.front = COLOR_NAMES[e.front];
      } else if (this.openLook && e.type === 'look-end') {
        this.openLook.endTurn = e.reached ? index : null;
        this.openLook.wrongTurns = e.wrongTurns;
        this.openLook.followed = e.followed;
        this.looks.push(this.openLook);
        this.openLook = null;
      }
    }
  }

  /** Save the open look as never reached, with its wrong turns so far. */
  private closeOpenLook(): void {
    if (!this.openLook) return;
    const t = this.tracker;
    const wrongTurns =
      t.kind === 'ready' || t.kind === 'following' || t.kind === 'off'
        ? t.look.wrongTurns
        : this.openLook.wrongTurns;
    this.looks.push({ ...this.openLook, endTurn: null, wrongTurns });
    this.openLook = null;
  }

  private finishLooks(): SavedLook[] {
    this.closeOpenLook();
    return this.looks;
  }

  /** ms since the start for each turn, on the computer clock corrected with the cube clock. */
  private times(): number[] {
    const times = fitTimes(this.turns);
    const start = this.startedByTurn && times.length > 0 ? times[0] : this.startedAt;
    return times.map((t) => Math.round(t - start));
  }

  /**
   * When a resync found the cube solved, the solving turn was never recorded, so every stage not
   * reached by then (usually PLL) ends at the last turn before it, with 0 moves.
   */
  private splits(times: number[]): Splits {
    const splits = computeSplits({ startDone: this.startDone, turns: this.turns, times });
    if (this.solvedByResync === null) return splits;
    const at = times[this.solvedByResync - 1] ?? 0;
    for (const stage of STAGES) {
      const split = splits[stage];
      if (split === null || split.at > at) splits[stage] = { at, moves: 0 };
    }
    return splits;
  }

  /** The pairs and OLL steps; null after a resync, because turns are missing then. */
  private subSplits(times: number[]): SubSplits | null {
    if (this.startState === null || this.resynced) return null;
    return computeSubSplits({
      start: this.startState,
      turns: this.turns.map((t) => t.turn),
      states: this.turns.map((t) => t.state),
      times,
    });
  }
}

/**
 * WCA rule for stopping with space on an unsolved cube: one face turn away is +2, further is a
 * DNF. Unknown state (the cube dropped out) adds nothing.
 */
function spaceStopPenalty(state: CubeState | null): Penalty {
  if (state === null) return NO_PENALTY;
  const away = turnsFromSolved(state);
  if (away === 0) return NO_PENALTY;
  if (away === 1) return { plus2s: 1, dnf: false };
  return { plus2s: 0, dnf: true };
}
