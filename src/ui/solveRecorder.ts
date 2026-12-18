import { formatFaceTurn, isSolved, toFacelets, type CubeState, type FaceTurn } from '../core/cube';
import { STAGES, stagesDone, turnsFromSolved } from '../core/stages';
import { NO_PENALTY, addPenalty, type Penalty, type Result } from '../core/timer';
import { computeSplits, fitTimes, type Splits, type TimedTurn } from '../core/timing';
import type { SavedSolve } from '../data/solve';

/** One turn as the session reports it, after it was applied to our tracked state. */
export interface TurnInfo {
  turn: FaceTurn;
  hostTime: number | null;
  cubeTime: number | null;
  /** Our tracked state after the turn; null before the starting state is known. */
  state: CubeState | null;
}

/** What the recorder adds to a saved solve when the cube was followed. */
export type CubeFields = Pick<
  SavedSolve,
  'cubeConnected' | 'startFacelets' | 'resynced' | 'turns' | 'splits' | 'timeMs' | 'penalty'
>;

/**
 * Records one solve from the cube: every turn between the start and the stop, with its times
 * and how many stages were done after it. From that it gives the live splits, tells when the
 * cube is solved, and at the end the turns, corrected splits and the space-stop penalty.
 */
export class SolveRecorder {
  private startedAt = 0;
  private startState: CubeState | null = null;
  private startDone = 0;
  private turns: (TimedTurn & { done: number })[] = [];
  private resynced = false;
  /** A resync found the cube solved: the solving turn itself was never recorded. */
  private solvedByResync = false;

  /** True between a start with the cube and the end of that solve. */
  get recording(): boolean {
    return this.startState !== null;
  }

  /**
   * The timer started. Records only when the cube is connected, its state is known and it isn't
   * solved; otherwise the solve is timed with the keyboard only.
   */
  start(startedAt: number, connected: boolean, state: CubeState | null): void {
    this.stop();
    if (!connected || state === null || isSolved(state)) return;
    this.startedAt = startedAt;
    this.startState = state;
    this.startDone = stagesDone(state);
  }

  /** Forget the solve (cancelled or finished). */
  stop(): void {
    this.startState = null;
    this.turns = [];
    this.resynced = false;
    this.solvedByResync = false;
  }

  /**
   * A turn while the solve runs. Returns the live splits, and the time of this turn if it
   * solved the cube (to stop the timer), else null.
   */
  turn(info: TurnInfo): { splits: Splits; solvedAt: number | null } | null {
    if (!this.recording || info.state === null) return null;
    const done = stagesDone(info.state);
    this.turns.push({ turn: info.turn, hostTime: info.hostTime, cubeTime: info.cubeTime, done });
    const solvedAt = done === 4 ? (info.hostTime ?? performance.now()) : null;
    return { splits: this.splits(), solvedAt };
  }

  /**
   * The cube's stickers disagreed with our state and its state (`state`) was taken. If that
   * state is solved (a lost turn on the final move), returns the time to stop the timer at: the
   * last recorded turn's time, or the start if no turn was recorded. Otherwise null.
   */
  resync(state: CubeState | null): number | null {
    if (!this.recording) return null;
    this.resynced = true;
    if (state === null || !isSolved(state)) return null;
    this.solvedByResync = true;
    const last = this.turns.at(-1);
    if (!last) return this.startedAt;
    return last.hostTime ?? fitTimes(this.turns).at(-1)!;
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
    const fields: CubeFields = {
      cubeConnected: true,
      startFacelets: toFacelets(this.startState!),
      resynced: this.resynced,
      turns: this.turns.map((t, i) => ({ turn: formatFaceTurn(t.turn), at: times[i] })),
      splits: this.finalSplits(times, timeMs),
      timeMs,
      penalty,
    };
    this.stop();
    return fields;
  }

  /** ms since the start for each turn, on the computer clock corrected with the cube clock. */
  private times(): number[] {
    return fitTimes(this.turns).map((t) => Math.round(t - this.startedAt));
  }

  /**
   * The saved splits. When a resync found the cube solved, the solving turn was never recorded,
   * so every stage not yet reached (usually PLL) ends at the solve's final time with 0 moves.
   */
  private finalSplits(times: number[], finalMs: number): Splits {
    const splits = this.splits(times);
    if (!this.solvedByResync) return splits;
    for (const stage of STAGES) splits[stage] ??= { at: finalMs, moves: 0 };
    return splits;
  }

  private splits(times = this.times()): Splits {
    return computeSplits({ startDone: this.startDone, turns: this.turns, times });
  }
}

/**
 * WCA rule for stopping with space on an unsolved cube: one face turn away is +2, further is a
 * DNF. Unknown state (the cube dropped out) adds nothing.
 */
export function spaceStopPenalty(state: CubeState | null): Penalty {
  if (state === null) return NO_PENALTY;
  const away = turnsFromSolved(state);
  if (away === 0) return NO_PENALTY;
  if (away === 1) return { plus2s: 1, dnf: false };
  return { plus2s: 0, dnf: true };
}
