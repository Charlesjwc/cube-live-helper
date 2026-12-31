import type { CubeState, FaceTurn } from '../core/cube';
import { PAUSE_RESTART_MS } from '../core/follow';
import { COLOR_NAMES } from '../core/moves';
import {
  pauseTracker,
  startTracker,
  trackTurn,
  type LookEvent,
  type Tracker,
} from '../core/tracker';
import type { SavedLook } from '../data/solve';

/**
 * Follows the last layer and keeps its looks as they are saved, each with the index of its turns.
 * It has its own tracker (core/tracker.ts), so the looks line up exactly with those turns. The
 * tracker is pure, so it gives the same answers as the helper's.
 */
export class LookRecorder {
  private tracker: Tracker = startTracker(null);
  /** Finished looks, and the one still open. */
  private looks: SavedLook[] = [];
  private openLook: SavedLook | null = null;
  /** The previous turn's time and state, for the pause that starts an off look over. */
  private previous: { time: number | null; state: CubeState } | null = null;

  /**
   * Starts following from a state (timer start or resync); an open look is kept as never reached.
   * If that state is already a last-layer case, its look opens here, at `index` (-1 = at the start).
   */
  startFrom(state: CubeState | null, index: number): void {
    this.closeOpenLook();
    // A fresh tracker is never off, so a pause just after this has nothing to start over.
    this.previous = null;
    this.tracker = startTracker(state);
    if (this.tracker.kind === 'ready' && 'name' in this.tracker.rec) {
      const { step, name } = this.tracker.rec;
      this.addEvents([{ type: 'look-start', step, name }], index);
    }
  }

  /** Turn `index` gave `state`, at `time` in ms (null when unknown). */
  turn(turn: FaceTurn, state: CubeState, time: number | null, index: number): void {
    try {
      this.pauseBefore(time, index);
      const tracked = trackTurn(this.tracker, turn, state);
      this.tracker = tracked.tracker;
      this.addEvents(tracked.events, index);
    } catch (err) {
      // The looks are extra: never let them stop the timing. Stop following the last layer
      // for the rest of this solve.
      console.error('Following the last layer failed', err);
      this.closeOpenLook();
      this.tracker = startTracker(null);
    }
    this.previous = { time, state };
  }

  /** All looks; the one still open as never reached. */
  finish(): SavedLook[] {
    this.closeOpenLook();
    return this.looks;
  }

  /**
   * As on the screen: when this turn came PAUSE_RESTART_MS or more after the previous one, an
   * off look ends and the tracker starts over from the previous turn's state, its events at the
   * previous turn's index.
   */
  private pauseBefore(time: number | null, index: number): void {
    const prev = this.previous;
    if (prev === null || prev.time === null || time === null) return;
    if (time - prev.time < PAUSE_RESTART_MS) return;
    const paused = pauseTracker(this.tracker, prev.state);
    this.tracker = paused.tracker;
    this.addEvents(paused.events, index - 1);
  }

  /** Turn the tracker's look events after turn `index` into saved looks. */
  private addEvents(events: LookEvent[], index: number): void {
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
}
