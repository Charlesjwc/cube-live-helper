import { SOLVED, formatFaceTurn, isSolved, toFacelets, type CubeState } from '../core/cube';
import { STAGES, stagesDone, turnsFromSolved } from '../core/stages';
import { NO_PENALTY, addPenalty, type Penalty, type Result } from '../core/timer';
import { computeSplits, fitTimes, type Splits, type TimedTurn } from '../core/timing';
import { splitsAsTries, timedTries, type TimedTry } from '../core/timedTries';
import type { SavedSolve } from '../data/solve';
import { LookRecorder } from './lookRecorder';
import type { TurnEvent } from './session';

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

/**
 * Records one solve from the cube: every turn between the start and the stop, with its times
 * and how many stages were done after it. From that it gives the tries so far, tells when the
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
  private looks = new LookRecorder();

  /** True between a start with the cube and the end of that solve. */
  get recording(): boolean {
    return this.startState !== null;
  }

  /**
   * The timer started. Records only when the cube is connected, its state is known and it isn't
   * solved; otherwise the solve is timed without the cube. When a turn started the timer, `state` is
   * the cube before it, and that turn comes next. Returns the tries before the first turn, or null
   * when it doesn't record.
   */
  start(
    startedAt: number,
    connected: boolean,
    state: CubeState | null,
    startedByTurn = false,
  ): TimedTry[] | null {
    this.stop();
    if (!connected || state === null || isSolved(state)) return null;
    this.startedAt = startedAt;
    this.startedByTurn = startedByTurn;
    this.startState = state;
    this.startDone = stagesDone(state);
    this.looks.startFrom(state, -1);
    return this.live();
  }

  /** Forget the solve (cancelled or finished). */
  stop(): void {
    this.startState = null;
    this.turns = [];
    this.resynced = false;
    this.solvedByResync = null;
    this.looks = new LookRecorder();
  }

  /**
   * A turn while the solve runs. Returns the tries so far, and the time of this turn if it solved the
   * cube (to stop the timer), else null.
   */
  turn(info: TurnEvent): { tries: TimedTry[]; solvedAt: number | null } | null {
    if (!this.recording || info.state === null) return null;
    // Turns after the cube was solved, before you press space, are no part of the last layer.
    const wasSolved = this.solvedByResync !== null || this.turns.some((t) => t.done === 4);
    const done = stagesDone(info.state);
    const { turn, hostTime, cubeTime, state } = info;
    this.turns.push({ turn, hostTime, cubeTime, state, done });
    if (!wasSolved) this.looks.turn(turn, state, hostTime, this.turns.length - 1);
    const solvedAt = done === 4 ? (info.hostTime ?? performance.now()) : null;
    return { tries: this.live(), solvedAt };
  }

  /** Every try so far; after a resync the splits, because turns are missing then. */
  live(): TimedTry[] {
    const times = this.times();
    if (this.resynced) return splitsAsTries(this.splits(times));
    return timedTries({
      start: this.startState!,
      turns: this.turns.map((t) => t.turn),
      states: this.turns.map((t) => t.state),
      times,
    });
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
    this.looks.startFrom(state, this.turns.length - 1);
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
      lastLayer: this.looks.finish(),
    };
    this.stop();
    return fields;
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
