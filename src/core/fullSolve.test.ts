/**
 * The whole helper on whole solves (spec docs/specs/v1.0-take-out.md): a simulated user does
 * exactly what the Helper panel shows, from scramble to solved.
 */

import { describe, expect, it } from 'vitest';
import type { Algorithm } from './algorithms';
import { startCross, trackCrossTurn, type CrossHelper } from './cross';
import { FACES, SOLVED, applyTurn, isSolved, type CubeState, type FaceTurn } from './cube';
import { D, applyTurns, seededRandom, turnsOf } from './f2l.fixture';
import { startF2lTracker, trackF2lTurn, type F2lTracker } from './f2lTracker';
import { parseAlg, type Frame } from './moves';
import { f2lDone } from './stages';
import { startTracker, trackTurn, type LookEvent, type Tracker } from './tracker';

/** More turns than any solve needs; reaching it means the helper goes round in circles. */
const MAX_TURNS = 500;

/** A cube with the three trackers the page runs, given one turn at a time. */
class Solver {
  state: CubeState;
  cross: CrossHelper;
  f2l: F2lTracker;
  lastLayer: Tracker;
  events: LookEvent[] = [];
  turns = 0;
  takeOuts = 0;
  private f2lWasDone: boolean;

  constructor(state: CubeState) {
    this.state = state;
    this.cross = startCross(state);
    this.f2l = startF2lTracker(state);
    this.lastLayer = startTracker(state);
    this.f2lWasDone = f2lDone(state);
  }

  play(turns: FaceTurn[]): void {
    for (const turn of turns) {
      if (++this.turns > MAX_TURNS) throw new Error('the solve does not end');
      this.state = applyTurn(this.state, turn);
      this.cross = trackCrossTurn(this.cross, turn, this.state);
      this.f2l = trackF2lTurn(this.f2l, turn, this.state);
      const { tracker, events } = trackTurn(this.lastLayer, turn, this.state);
      this.lastLayer = tracker;
      this.events.push(...events);
      this.f2lWasDone ||= f2lDone(this.state);
      if (tracker.kind === 'off') throw new Error('the last-layer tracker went off');
      if (!this.f2lWasDone && this.f2l.kind === 'off') throw new Error('the F2L tracker went off');
    }
  }

  solveCross(): void {
    while (this.cross.kind === 'cross') this.play([this.cross.plan[0]]);
  }

  /** One pair, or one insert that takes a piece out, read from the F2L view. */
  f2lStep(): void {
    const t = this.f2l;
    if (t.kind !== 'ready') throw new Error(`the F2L view shows nothing to start: ${t.kind}`);
    if (t.suggested !== null) {
      const p = t.pairs[t.suggested];
      if (p.kind !== 'case') throw new Error('the suggested pair is not a case');
      for (const turn of [...D(p.pre), ...turnsOf(p.alg, p.frame)]) {
        this.play([turn]);
        // While you do it, the panel keeps showing this pair.
        if (this.f2l.kind === 'following' && this.f2l.candidates[0].pair !== t.suggested) {
          throw new Error('the F2L view switched to another pair');
        }
      }
    } else {
      // In very rare positions no single insert works (see f2l.test.ts); this seed never meets one.
      if (t.takeOut === null) throw new Error('every pair is stuck and no insert is shown');
      this.takeOuts++;
      this.play([...D(t.takeOut.pre), ...turnsOf(t.takeOut.alg, t.takeOut.frame)]);
    }
  }

  /** One look: the U turn first, then each step the last-layer view says is next. */
  lastLayerStep(): void {
    let t = this.lastLayer;
    if (t.kind === 'aligned') return this.play(D(t.auf));
    if (t.kind !== 'ready') throw new Error(`the last-layer view shows no case: ${t.kind}`);
    const { frame, auf } = t.advice;
    const { algorithm } = t;
    this.play(D(auf));
    t = this.lastLayer;
    if (t.kind !== 'ready' || t.advice.auf !== 0 || t.advice.frame !== frame) {
      throw new Error('the U turn did not line the case up');
    }
    this.followAlgorithm(algorithm, frame);
  }

  private followAlgorithm(algorithm: Algorithm, frame: Frame): void {
    const ends = () => this.events.filter((e) => e.type === 'look-end').length;
    const before = ends();
    const { steps } = parseAlg(algorithm.alg, frame);
    let done = 0;
    while (ends() === before) {
      // Rotations are done in your hands: the cube reports nothing.
      while (steps[done].turns.length === 0) done++;
      this.play(steps[done].turns);
      if (ends() > before) return;
      const t = this.lastLayer;
      if (t.kind !== 'following' || !t.frames.includes(frame) || t.done <= done) {
        throw new Error(`${algorithm.name} is not followed at step ${done + 1}`);
      }
      done = t.done;
    }
  }
}

/** 25 random face turns, never the same face twice in a row. */
function scramble(random: () => number): FaceTurn[] {
  const turns: FaceTurn[] = [];
  while (turns.length < 25) {
    const face = FACES[Math.floor(random() * 6)];
    if (turns[turns.length - 1]?.face === face) continue;
    turns.push({ face, amount: (1 + Math.floor(random() * 3)) as 1 | 2 | 3 });
  }
  return turns;
}

describe('whole solves, doing exactly what the helper shows', () => {
  it('solves 300 scrambles with help at every stage', () => {
    const random = seededRandom(1000);
    let takeOuts = 0;
    for (let i = 0; i < 300; i++) {
      const s = new Solver(applyTurns(SOLVED, scramble(random)));
      try {
        s.solveCross();
        while (!f2lDone(s.state)) s.f2lStep();
        while (s.lastLayer.kind !== 'solved') s.lastLayerStep();
      } catch (err) {
        throw new Error(`scramble ${i}: ${(err as Error).message}`);
      }
      expect(isSolved(s.state), `scramble ${i}`).toBe(true);
      const starts = s.events.filter((e) => e.type === 'look-start');
      const ends = s.events.filter((e) => e.type === 'look-end');
      expect(ends, `scramble ${i}`).toHaveLength(starts.length);
      for (const end of ends) {
        expect(end, `scramble ${i}`).toEqual({
          type: 'look-end',
          reached: true,
          followed: true,
          wrongTurns: 0,
        });
      }
      takeOuts += s.takeOuts;
    }
    // About 4 in 10 solves reach a point where every unsolved pair is stuck.
    expect(takeOuts).toBeGreaterThan(50);
  }, 30_000);
});
