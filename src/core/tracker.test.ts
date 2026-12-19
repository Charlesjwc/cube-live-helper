import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, sameState, type CubeState, type FaceTurn } from './cube';
import { ALGORITHMS, algorithmFor, caseState, type Algorithm } from './algorithms';
import { LL_FRAMES, invertTurns, parseAlg, userTurnText, type Frame } from './moves';
import { holdAdvice } from './cases';
import { f2lDone } from './stages';
import {
  OFF_AFTER_UNDO_TURNS,
  OTHER_CASE_AFTER_TURNS,
  OTHER_CASE_AFTER_STEPS,
  pauseTracker,
  startTracker,
  trackTurn,
  type LookEvent,
  type Tracker,
} from './tracker';

const GREEN = LL_FRAMES[0];

/** A cube in your hands with the tracker following it. */
class Session {
  cube: CubeState;
  tracker: Tracker;
  events: LookEvent[] = [];
  history: Tracker[] = [];
  constructor(state: CubeState) {
    this.cube = state;
    this.tracker = startTracker(state);
  }
  turn(t: FaceTurn) {
    this.cube = applyTurn(this.cube, t);
    const r = trackTurn(this.tracker, t, this.cube);
    this.tracker = r.tracker;
    this.events.push(...r.events);
    this.history.push(r.tracker);
    return this;
  }
  turns(ts: FaceTurn[]) {
    ts.forEach((t) => this.turn(t));
    return this;
  }
  /** Play an algorithm written your way, held in `frame`. */
  alg(text: string, frame: Frame = GREEN) {
    return this.turns(parseAlg(text, frame).steps.flatMap((s) => s.turns));
  }
  /** Your U turns (our D). */
  u(k: number) {
    if (k % 4 !== 0) this.turn({ face: 'D', amount: (k % 4) as 1 | 2 | 3 });
    return this;
  }
  clear() {
    this.events = [];
    this.history = [];
    return this;
  }
}

const D = (k: number): FaceTurn => ({ face: 'D', amount: k as 1 | 2 | 3 });
const our = (text: string): FaceTurn[] =>
  parseAlg(text, { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' }).steps.flatMap((s) => s.turns);
/** The tracker, which must be following. */
function following(s: Session) {
  const t = s.tracker;
  if (t.kind !== 'following') throw new Error(`not following: ${t.kind}`);
  return t;
}
const kinds = (s: Session) => s.history.map((t) => t.kind);
const turnsOf = (a: Algorithm, frame: Frame) =>
  parseAlg(a.alg, frame).steps.flatMap((s) => s.turns);
const sune = algorithmFor('oll-corners', 'Sune');
const antisune = algorithmFor('oll-corners', 'Antisune');

describe('startTracker', () => {
  it('is idle, not a crash, on an impossible position no rule names', () => {
    // One flipped top edge can't happen on a real cube: recognize names it '?'.
    const eo = [...SOLVED.eo];
    eo[4] = 1;
    const t = startTracker({ ...SOLVED, eo });
    expect(t.kind).toBe('idle');
  });

  it('is idle with no cube state, or F2L not done', () => {
    expect(startTracker(null).kind).toBe('idle');
    expect(startTracker(applyAlg(SOLVED, "R U R'")).kind).toBe('idle');
  });

  it('is solved on a solved cube, aligned one U turn away', () => {
    expect(startTracker(SOLVED).kind).toBe('solved');
    const t = startTracker(applyTurn(SOLVED, D(1)));
    expect(t).toMatchObject({ kind: 'aligned', auf: 3, frame: null });
  });

  it('is ready on a last-layer case, with no known hold', () => {
    const t = startTracker(caseState(sune));
    expect(t.kind).toBe('ready');
    if (t.kind !== 'ready') return;
    expect(t.algorithm).toBe(sune);
    expect(t.advice.auf).toBe(0);
    expect(t.wrong).toBeNull();
    expect(t.lastFrame).toBeNull();
  });

  it('exports the agreed constants', () => {
    expect(OFF_AFTER_UNDO_TURNS).toBe(8);
    expect(OTHER_CASE_AFTER_STEPS).toBe(3);
    expect(OTHER_CASE_AFTER_TURNS).toBe(2);
  });
});

describe('every algorithm, every hold, played cleanly', () => {
  it.each(ALGORITHMS.map((a) => [`${a.step} ${a.name}`, a] as const))('%s', (_, a) => {
    for (const frame of LL_FRAMES) {
      for (let before = 0; before < 4; before++) {
        // The case held in `frame`, turned by `before` U turns. With no known hold, the
        // advice picks a hold that needs no U turn.
        const s = new Session(caseState(a, frame));
        s.u(before);
        s.tracker = startTracker(s.cube);
        expect(s.tracker.kind).toBe('ready');
        if (s.tracker.kind !== 'ready') return;
        // Do the advised AUF in the advised hold (no known hold: always 0 turns).
        const advice = s.tracker.advice;
        expect(advice.auf).toBe(0);
        const steps = parseAlg(a.alg, advice.frame).steps;
        s.clear();
        let lastDone = 0;
        // The last step with turns (some algorithms end with a rotation such as x').
        const lastTurning = steps.map((st) => st.turns.length > 0).lastIndexOf(true);
        steps.forEach((step, i) => {
          s.turns(step.turns);
          const t = s.tracker;
          if (i < lastTurning && step.turns.length > 0) {
            expect(t.kind).toBe('following');
            if (t.kind === 'following') {
              expect(t.wrong).toBeNull();
              expect(t.done).toBeGreaterThanOrEqual(i + 1);
              expect(t.done).toBeGreaterThanOrEqual(lastDone);
              lastDone = t.done;
            }
          }
        });
        expect(kinds(s)).not.toContain('off');
        const types = s.events.map((e) => e.type);
        expect(types.filter((x) => x === 'look-frame')).toHaveLength(1);
        const end = s.events.find((e) => e.type === 'look-end');
        expect(end).toEqual({ type: 'look-end', reached: true, followed: true, wrongTurns: 0 });
        expect(types.indexOf('look-frame')).toBeLessThan(types.indexOf('look-end'));
        // The next recognition: a new look, aligned or solved, and the hold carried over.
        expect(['ready', 'aligned', 'solved']).toContain(s.tracker.kind);
        if (s.tracker.kind === 'ready') {
          expect(s.tracker.lastFrame).not.toBeNull();
          expect(s.tracker.advice.frame).toBe(s.tracker.lastFrame);
          expect(types[types.length - 1]).toBe('look-start');
        }
      }
    }
  });

  it('reports the front you actually hold', () => {
    for (const a of [sune, algorithmFor('pll', 'T'), algorithmFor('oll-edges', 'Line')]) {
      for (const frame of LL_FRAMES) {
        const s = new Session(caseState(a, frame));
        if (s.tracker.kind !== 'ready') throw new Error('not ready');
        // Play in the hold the case was built for (preAuf there is 0 too).
        s.alg(a.alg, frame);
        const f = s.events.find((e) => e.type === 'look-frame');
        expect(f).toEqual({ type: 'look-frame', front: frame.F });
      }
    }
  });

  it('follows every algorithm with your U turns first, in a known hold', () => {
    for (const a of ALGORITHMS) {
      for (const frame of LL_FRAMES) {
        for (const before of [1, 2, 3]) {
          // Start one look earlier so the hold is known: finish a fake "previous" look by
          // forcing lastFrame through the tracker value.
          const start = applyTurn(caseState(a, frame), D(before));
          const t0 = startTracker(start);
          if (t0.kind !== 'ready') throw new Error('not ready');
          const t: Tracker = {
            ...t0,
            lastFrame: frame,
            advice: holdAdvice(start, a, frame),
          };
          expect(t.advice.frame).toBe(frame);
          const s = new Session(start);
          s.tracker = t;
          s.u(t.advice.auf);
          expect(s.tracker.kind).toBe('ready');
          expect(s.events).toEqual([]);
          s.alg(a.alg, frame);
          const end = s.events.find((e) => e.type === 'look-end');
          expect(end).toEqual({ type: 'look-end', reached: true, followed: true, wrongTurns: 0 });
        }
      }
    }
  });
});

describe('half turns and slices done another way', () => {
  it("U2 played as U U or U' U' is never wrong", () => {
    for (const split of [our('D D'), our("D' D'")]) {
      // Sune in green: R U R' U R U2 R' → our L D L' D L D2 L'.
      const s = new Session(caseState(sune)).turns(our("L D L' D L")).turns(split);
      for (const t of s.history) expect('wrong' in t ? t.wrong : null).toBeNull();
      expect(kinds(s)).not.toContain('off');
      s.turns(our("L'"));
      expect(s.events.find((e) => e.type === 'look-end')).toMatchObject({
        reached: true,
        followed: true,
        wrongTurns: 0,
      });
    }
  });

  it('M2 reported as R2 L2, L2 R2 or L R L R is never wrong', () => {
    const ua = algorithmFor('pll', 'Ua');
    // Ua: M2 U M U2 M' U M2. In green, M2 = our L2 R2.
    const rest = turnsOf(ua, GREEN).slice(2);
    for (const first of [our('R2 L2'), our('L2 R2'), our('L R L R'), our("R' L' R' L'")]) {
      const s = new Session(caseState(ua)).turns(first);
      expect(s.tracker.kind).toBe('following');
      for (const t of s.history) expect('wrong' in t ? t.wrong : null).toBeNull();
      s.turns(rest);
      expect(s.events.find((e) => e.type === 'look-end')).toMatchObject({
        reached: true,
        followed: true,
        wrongTurns: 0,
      });
    }
  });

  it('a slice done one face at a time keeps done until both are turned', () => {
    const ua = algorithmFor('pll', 'Ua');
    const s = new Session(caseState(ua)).turns(our('R2'));
    expect(s.tracker).toMatchObject({ kind: 'following', done: 0, wrong: null });
    s.turns(our('L2'));
    expect(s.tracker).toMatchObject({ kind: 'following', done: 1 });
  });
});

describe('wrong turn and undo', () => {
  it('names the undo turn, comes back on the path, and counts one wrong turn', () => {
    const s = new Session(caseState(sune)).alg('R U');
    expect(s.tracker).toMatchObject({ kind: 'following', done: 2, wrong: null });
    s.turns(our('F'));
    const t = s.tracker;
    expect(t.kind).toBe('following');
    if (t.kind !== 'following') return;
    expect(t.wrong?.undo).toEqual(our("F'"));
    expect(t.wrong?.otherCase).toBeNull();
    expect(userTurnText(t.wrong!.undo[0], t.frames[0])).toBe("F'");
    expect(t.look.wrongTurns).toBe(1);
    s.turns(our("F'"));
    expect(s.tracker).toMatchObject({ kind: 'following', done: 2, wrong: null });
    s.alg("R' U R U2 R'");
    expect(s.events.find((e) => e.type === 'look-end')).toEqual({
      type: 'look-end',
      reached: true,
      followed: true,
      wrongTurns: 1,
    });
  });

  it('only the first turn off the path counts; the undo list grows and simplifies', () => {
    const s = new Session(caseState(sune)).alg('R U');
    s.turns(our('F B'));
    if (s.tracker.kind !== 'following') throw new Error();
    expect(s.tracker.look.wrongTurns).toBe(1);
    expect(s.tracker.wrong?.undo).toEqual(our("B' F'"));
    s.turns(our('B'));
    if (s.tracker.kind !== 'following') throw new Error();
    expect(s.tracker.wrong?.undo).toEqual(our("B2 F'"));
    s.turns(our("B2 F'"));
    expect(s.tracker).toMatchObject({ kind: 'following', done: 2, wrong: null });
    s.turns(our('R'));
    if (s.tracker.kind !== 'following') throw new Error();
    expect(s.tracker.look.wrongTurns).toBe(2);
  });

  it('a wrong first turn in ready gives the undo back to the ready state', () => {
    const s = new Session(caseState(sune)).turns(our('F'));
    expect(s.tracker).toMatchObject({ kind: 'ready', wrong: { undo: our("F'"), otherCase: null } });
    s.turns(our("F'"));
    expect(s.tracker).toMatchObject({ kind: 'ready', wrong: null });
    if (s.tracker.kind !== 'ready') return;
    expect(s.tracker.look.wrongTurns).toBe(1);
    s.alg(sune.alg);
    expect(s.events.find((e) => e.type === 'look-end')).toMatchObject({ wrongTurns: 1 });
  });

  it('a U turn while wrong in ready is not an AUF', () => {
    const s = new Session(caseState(sune)).turns(our('F'));
    s.u(1);
    expect(s.tracker).toMatchObject({ kind: 'ready' });
    if (s.tracker.kind !== 'ready') return;
    expect(s.tracker.wrong?.undo).toEqual(our("D' F'"));
    expect(sameState(s.tracker.state, caseState(sune))).toBe(true);
  });
});

describe('off', () => {
  it('goes off after more than 8 undo turns, and a new look starts once F2L is back', () => {
    const s = new Session(caseState(sune)).alg('R U');
    const wrong = our('F R F R F R F R F');
    wrong.slice(0, 8).forEach((t) => s.turn(t));
    expect(s.tracker.kind).toBe('following');
    s.turn(wrong[8]);
    expect(s.tracker).toMatchObject({ kind: 'off', step: 'oll-corners' });
    s.clear();
    s.turns(invertTurns(wrong).slice(0, 8));
    expect(s.tracker.kind).toBe('off');
    expect(s.events).toEqual([]);
    s.turns(invertTurns(wrong).slice(8));
    // Back at the state after R U, which still has F2L broken: still off.
    expect(s.tracker.kind).toBe('off');
    expect(s.events).toEqual([]);
    s.alg("U' R'");
    // F2L is back, so the old look ends and a new one starts.
    expect(s.events[0]).toEqual({
      type: 'look-end',
      reached: false,
      followed: false,
      wrongTurns: 1,
    });
    expect(s.events[1]).toMatchObject({ type: 'look-start', step: 'oll-corners' });
  });

  it('finishing your own way ends the look reached but not followed', () => {
    const s = new Session(caseState(sune)).alg("R U R' U");
    expect(s.tracker).toMatchObject({ kind: 'following', done: 4 });
    const wrong = our('F R F R F R F R F');
    s.turns(wrong);
    expect(s.tracker.kind).toBe('off');
    s.clear();
    // Undo the wrong turns: back after R U R' U, where F2L is still broken.
    s.turns(invertTurns(wrong));
    expect(s.tracker.kind).toBe('off');
    expect(s.events).toEqual([]);
    // Finish the Sune: OLL is done (and this case has PLL done too), so it ends reached.
    s.alg("R U2 R'");
    expect(s.events).toEqual([{ type: 'look-end', reached: true, followed: false, wrongTurns: 1 }]);
    expect(s.tracker.kind).toBe('solved');
  });

  it('a look that ends off with a later step reached starts that step', () => {
    // Sune case with a T perm on top: finishing OLL your own way starts the PLL look.
    const t = algorithmFor('pll', 'T');
    const start = invertTurns(turnsOf(sune, GREEN)).reduce(
      applyTurn,
      invertTurns(turnsOf(t, GREEN)).reduce(applyTurn, SOLVED),
    );
    const s = new Session(start).alg("R U R' U").turns(our('F R F R F R F R F'));
    expect(s.tracker.kind).toBe('off');
    s.clear()
      .turns(invertTurns(our('F R F R F R F R F')))
      .alg("R U2 R'");
    expect(s.events).toEqual([
      { type: 'look-end', reached: true, followed: false, wrongTurns: 1 },
      { type: 'look-start', step: 'pll', name: 'T' },
    ]);
  });

  it('stays off while F2L is broken', () => {
    const s = new Session(caseState(sune)).alg('R U').turns(our('F R F R F R F R F'));
    s.turns(our('R U F'));
    expect(s.tracker.kind).toBe('off');
  });
});

describe('another case', () => {
  it("names Sune while you do Sune's turns on an Antisune", () => {
    const s = new Session(caseState(antisune));
    // R: on Antisune's path too. U: partway through its U2. R': off the path.
    s.alg('R');
    expect(s.tracker).toMatchObject({ kind: 'following', wrong: null });
    s.alg('U');
    expect(s.tracker).toMatchObject({ kind: 'following', wrong: null });
    s.alg("R'");
    if (s.tracker.kind !== 'following') throw new Error(s.tracker.kind);
    expect(s.tracker.wrong?.otherCase).toBe(sune);
  });

  it('after only 2 of its steps there is no other case', () => {
    // From the Sune case, Antisune's R U2 is 2 steps: R matches Sune, U2 is a wrong turn.
    const s = new Session(caseState(sune)).alg('R U2');
    expect(following(s).wrong).not.toBeNull();
    expect(following(s).wrong?.otherCase).toBeNull();
    s.alg("R'");
    expect(following(s).wrong?.otherCase).toBe(antisune);
  });

  it('stays guiding however long the undo list is while the other case fits', () => {
    // Sune case, U, then the H algorithm: the undo list grows past the limit while H still fits.
    const h = algorithmFor('oll-corners', 'H');
    const s = new Session(caseState(sune)).u(1);
    let longest = 0;
    for (const step of parseAlg(h.alg, GREEN).steps) {
      s.turns(step.turns);
      const t = s.tracker;
      if (t.kind !== 'following' && t.kind !== 'ready') break;
      if (t.wrong?.otherCase === h) longest = Math.max(longest, t.wrong.undo.length);
    }
    expect(longest).toBeGreaterThan(OFF_AFTER_UNDO_TURNS);
  });

  it('doing all of another case ends the look and starts the next one', () => {
    // Sune case, U2, then the whole Antisune.
    const s = new Session(caseState(sune)).u(2).clear();
    const steps = parseAlg(antisune.alg, GREEN).steps;
    steps.forEach((step, i) => {
      s.turns(step.turns);
      if (i >= 2 && i < steps.length - 1 && s.tracker.kind !== 'idle') {
        expect('wrong' in s.tracker && s.tracker.wrong?.otherCase).toBe(antisune);
      }
    });
    expect(s.events[0]).toEqual({
      type: 'look-end',
      reached: false,
      followed: false,
      wrongTurns: 1,
    });
    expect(s.events[1]).toEqual({ type: 'look-start', step: 'oll-corners', name: 'Antisune' });
  });
});

describe('AUF', () => {
  it('U turns in ready change the advice but are never wrong', () => {
    const s = new Session(caseState(sune));
    for (let i = 0; i < 6; i++) {
      s.u(1);
      expect(s.tracker).toMatchObject({ kind: 'ready', wrong: null });
      if (s.tracker.kind === 'ready') {
        expect(s.tracker.advice.auf).toBe(0);
        expect(sameState(s.tracker.state, s.cube)).toBe(true);
      }
    }
    expect(s.events).toEqual([]);
  });

  it('with a known hold, the advice keeps that hold and names the U turn', () => {
    const start = caseState(sune);
    const t0 = startTracker(start);
    if (t0.kind !== 'ready') throw new Error();
    const s = new Session(start);
    s.tracker = { ...t0, lastFrame: LL_FRAMES[2], advice: holdAdvice(start, sune, LL_FRAMES[2]) };
    for (let i = 0; i < 4; i++) {
      s.u(1);
      if (s.tracker.kind !== 'ready') throw new Error();
      expect(s.tracker.advice.frame).toBe(LL_FRAMES[2]);
      expect(s.tracker.lastFrame).toBe(LL_FRAMES[2]);
    }
  });
});

describe('two looks and PLL', () => {
  it('Line → Sune → T perm → final U', () => {
    const line = algorithmFor('oll-edges', 'Line');
    const t = algorithmFor('pll', 'T');
    // Build the last layer backwards: final U', then T perm, Sune and Line undone.
    let start: CubeState = applyTurn(SOLVED, D(1));
    for (const a of [t, sune, line])
      start = invertTurns(turnsOf(a, GREEN)).reduce(applyTurn, start);
    const s = new Session(start);
    expect(s.tracker).toMatchObject({ kind: 'ready', rec: { name: 'Line' } });
    s.events = [{ type: 'look-start', step: 'oll-edges', name: 'Line' }];
    s.alg(line.alg);
    const afterLine = s.tracker;
    expect(afterLine.lastFrame).toBe(GREEN);
    s.alg(sune.alg);
    s.alg(t.alg);
    expect(s.tracker).toMatchObject({ kind: 'aligned', auf: 3, frame: GREEN });
    s.u(3);
    expect(s.tracker).toEqual({ kind: 'solved', lastFrame: null });
    expect(s.events).toEqual([
      { type: 'look-start', step: 'oll-edges', name: 'Line' },
      { type: 'look-frame', front: 'F' },
      { type: 'look-end', reached: true, followed: true, wrongTurns: 0 },
      { type: 'look-start', step: 'oll-corners', name: 'Sune' },
      { type: 'look-frame', front: 'F' },
      { type: 'look-end', reached: true, followed: true, wrongTurns: 0 },
      { type: 'look-start', step: 'pll', name: 'T' },
      { type: 'look-frame', front: 'F' },
      { type: 'look-end', reached: true, followed: true, wrongTurns: 0 },
    ]);
  });

  it('a wrong U turn when aligned stays aligned with the new U turn', () => {
    const s = new Session(applyTurn(SOLVED, D(1)));
    s.u(1);
    expect(s.tracker).toMatchObject({ kind: 'aligned', auf: 2 });
    s.u(2);
    expect(s.tracker.kind).toBe('solved');
  });

  it('breaking F2L from solved or aligned goes idle', () => {
    expect(new Session(SOLVED).turns(our('R')).tracker.kind).toBe('idle');
    expect(new Session(applyTurn(SOLVED, D(1))).turns(our('F')).tracker.kind).toBe('idle');
    expect(new Session(SOLVED).turns(our('R')).tracker.lastFrame).toBeNull();
  });

  it('from idle, finishing F2L starts a look', () => {
    const s = new Session(applyAlg(caseState(sune), "L D L'"));
    expect(s.tracker.kind).toBe('idle');
    s.turns(our("L D' L'"));
    expect(s.tracker.kind).toBe('ready');
    expect(s.events).toEqual([{ type: 'look-start', step: 'oll-corners', name: 'Sune' }]);
  });
});

describe('frame ambiguity', () => {
  it('Ua fits only one hold, so the front is known at the first turn', () => {
    // Only one yellow-up hold needs no U turn for Ua, so there is nothing to narrow.
    const ua = algorithmFor('pll', 'Ua');
    const s = new Session(caseState(ua)).alg('M2');
    if (s.tracker.kind !== 'following') throw new Error();
    expect(s.tracker.frames).toEqual([GREEN]);
    expect(s.events).toEqual([{ type: 'look-frame', front: 'F' }]);
  });

  it('cases that fit several holds narrow to one, with one look-frame before the end', () => {
    let several = 0;
    for (const a of ALGORITHMS) {
      const s = new Session(caseState(a));
      s.alg(parseAlg(a.alg, GREEN).steps[0].text);
      // Skip a first step that is a rotation: play until following.
      const steps = parseAlg(a.alg, GREEN).steps;
      let i = 1;
      while (s.tracker.kind !== 'following') s.turns(steps[i++].turns);
      if (following(s).frames.length > 1) several++;
      steps.slice(i).forEach((st) => s.turns(st.turns));
      const types = s.events.map((e) => e.type);
      expect(types.filter((x) => x === 'look-frame')).toHaveLength(1);
      expect(types.indexOf('look-frame')).toBeLessThan(types.indexOf('look-end'));
    }
    // H perm at least starts with several holds.
    expect(several).toBeGreaterThan(0);
  });

  it('H perm never narrows: frames[0] is kept and sent just before the end', () => {
    const h = algorithmFor('pll', 'H');
    const s = new Session(caseState(h));
    const steps = parseAlg(h.alg, GREEN).steps;
    steps.slice(0, -1).forEach((st) => {
      s.turns(st.turns);
      if (s.tracker.kind === 'following') expect(s.tracker.frames.length).toBeGreaterThan(1);
    });
    s.turns(steps[steps.length - 1].turns);
    const types = s.events.map((e) => e.type);
    expect(types).toEqual(['look-frame', 'look-end']);
    expect(s.events[0]).toEqual({ type: 'look-frame', front: 'F' });
  });
});

describe('undoing back along the path', () => {
  it('going back one step lowers done', () => {
    const s = new Session(caseState(sune)).alg("R U R'");
    expect(s.tracker).toMatchObject({ kind: 'following', done: 3 });
    s.alg('R');
    expect(s.tracker).toMatchObject({ kind: 'following', done: 2, wrong: null });
    s.alg("U'");
    expect(s.tracker).toMatchObject({ kind: 'following', done: 1, wrong: null });
  });
});

describe('review fixes', () => {
  it('undoing back to the start returns to ready, so a U turn is an AUF', () => {
    const s = new Session(caseState(sune)).alg("R R'");
    expect(s.tracker).toMatchObject({ kind: 'ready', wrong: null });
    s.clear().u(1);
    expect(s.tracker).toMatchObject({ kind: 'ready', wrong: null });
    expect(s.events).toEqual([]);
    if (s.tracker.kind !== 'ready') return;
    expect(s.tracker.look.wrongTurns).toBe(0);
    // And the algorithm can then be started in the hold the advice names.
    s.alg(sune.alg, s.tracker.advice.frame);
    expect(s.events.find((e) => e.type === 'look-end')).toEqual({
      type: 'look-end',
      reached: true,
      followed: true,
      wrongTurns: 0,
    });
  });

  it('while wrong in following, state is the cube state now', () => {
    const s = new Session(caseState(sune)).alg('R U').turns(our('F'));
    expect(sameState(following(s).state, s.cube)).toBe(true);
    expect(sameState(following(s).look.current, s.cube)).toBe(true);
  });
});

describe('functional test fixes', () => {
  /** Play an algorithm with the turns of written steps i and i + 1 swapped. */
  function playSwapped(s: Session, a: Algorithm, i: number, frame: Frame = GREEN) {
    const steps = parseAlg(a.alg, frame).steps;
    steps.forEach((st, k) => {
      if (k === i) s.turns(steps[i + 1].turns);
      else if (k === i + 1) s.turns(steps[i].turns);
      else s.turns(st.turns);
      if (s.tracker.kind === 'following') expect(s.tracker.wrong).toBeNull();
    });
    return s;
  }
  const end = (s: Session) => s.events.find((e) => e.type === 'look-end');
  const tokenIndex = (alg: string, token: string) => alg.split(' ').indexOf(token);

  describe('A: opposite-face neighbouring steps in either order', () => {
    it.each([
      ['pll', 'Ga'],
      ['pll', 'Gb'],
      ['pll', 'Gc'],
      ['pll', 'Gd'],
      ['oll-edges', 'Dot'],
    ] as const)('%s %s with its pair swapped is never wrong', (step, name) => {
      const a = algorithmFor(step, name);
      // The neighbouring steps that turn opposite faces, such as U' D or F' f.
      const st = parseAlg(a.alg, GREEN).steps;
      const opposite: Record<string, string> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
      const i = st.findIndex(
        (x, k) =>
          k + 1 < st.length &&
          x.turns.length === 1 &&
          st[k + 1].turns.length === 1 &&
          opposite[x.turns[0].face] === st[k + 1].turns[0].face,
      );
      expect(i).toBeGreaterThan(0);
      for (const frame of LL_FRAMES) {
        const s = new Session(caseState(a, frame));
        playSwapped(s, a, i, frame);
        expect(end(s)).toEqual({ type: 'look-end', reached: true, followed: true, wrongTurns: 0 });
      }
    });

    it("the reviewer repro: Ga with D before U' ends with 0 wrong turns", () => {
      const s = new Session(caseState(algorithmFor('pll', 'Ga')));
      s.alg("R2 U R' U R' U' R U' R2 D U' R' U R D'");
      expect(end(s)).toMatchObject({ reached: true, followed: true, wrongTurns: 0 });
    });

    it('only the second of the pair done is partway, not a new step', () => {
      const ga = algorithmFor('pll', 'Ga');
      const s = new Session(caseState(ga)).alg("R2 U R' U R' U' R U' R2 D");
      expect(following(s)).toMatchObject({ done: 9, wrong: null });
      s.alg("U'");
      expect(following(s)).toMatchObject({ done: 11, wrong: null });
    });
  });

  describe('B: F2L done off the path', () => {
    it.each([
      ['oll-edges', 'Dot', "F'"],
      ['pll', 'E', "D'"],
      ['pll', 'Y', "F'"],
    ] as const)('%s %s: U U where F2L is done stays a wrong turn to undo', (step, name, token) => {
      const a = algorithmFor(step, name);
      const steps = parseAlg(a.alg, GREEN).steps;
      const upTo = tokenIndex(a.alg, token) + 1;
      const s = new Session(caseState(a));
      steps.slice(0, upTo).forEach((st) => s.turns(st.turns));
      expect(f2lDone(s.cube)).toBe(true);
      expect(following(s).wrong).toBeNull();
      s.clear().u(1).u(1);
      expect(s.events).toEqual([]);
      expect(following(s).wrong?.undo).toEqual(our('D2'));
      expect(userTurnText(following(s).wrong!.undo[0], GREEN)).toBe('U2');
      s.u(2);
      expect(following(s).wrong).toBeNull();
      steps.slice(upTo).forEach((st) => s.turns(st.turns));
      expect(end(s)).toEqual({ type: 'look-end', reached: true, followed: true, wrongTurns: 1 });
    });

    it('a state of an earlier step stays a wrong turn, even after non-U turns', () => {
      // Y perm after F': F2L is done, and with a U turn it reads as an OLL case (earlier step).
      const y = algorithmFor('pll', 'Y');
      const steps = parseAlg(y.alg, GREEN).steps;
      const s = new Session(caseState(y));
      steps.slice(0, 9).forEach((st) => s.turns(st.turns));
      s.clear().u(1).turns(our("R R'"));
      expect(f2lDone(s.cube)).toBe(true);
      expect(s.events).toEqual([]);
      expect(following(s).wrong?.undo).toEqual(our("D'"));
    });

    it("Dot after F', then U R R' comes down to a U turn: stays wrong in the same look", () => {
      const dot = algorithmFor('oll-edges', 'Dot');
      const steps = parseAlg(dot.alg, GREEN).steps;
      const s = new Session(caseState(dot));
      steps.slice(0, 6).forEach((st) => s.turns(st.turns));
      expect(f2lDone(s.cube)).toBe(true);
      s.clear().u(1).turns(our("R R'"));
      expect(s.events).toEqual([]);
      expect(following(s).wrong?.undo).toEqual(our("D'"));
      expect(following(s).algorithm).toBe(dot);
    });

    it('finishing another whole algorithm that lands on an earlier step starts that look', () => {
      // The reviewer's repro: a T perm look (green, after a U), and you do the H OLL algorithm
      // instead; the detour is longer than OFF_AFTER_UNDO_TURNS.
      const t = algorithmFor('pll', 'T');
      const h = algorithmFor('oll-corners', 'H');
      const s = new Session(caseState(t)).u(1).clear().alg(h.alg);
      // T perm also starts with R U R', so the T look is followed (look-frame) before going wrong.
      s.events = s.events.filter((e) => e.type !== 'look-frame');
      expect(s.events[0]).toEqual({
        type: 'look-end',
        reached: false,
        followed: false,
        wrongTurns: 1,
      });
      expect(s.events[1]).toMatchObject({ type: 'look-start', step: 'oll-corners' });
      expect(s.tracker.kind).toBe('ready');
    });

    it('finishing another algorithm that reaches this step or later still ends the look', () => {
      // From the Sune case: U2 then the whole Antisune (as in the spec): a new look starts.
      const s = new Session(caseState(sune)).u(2).clear().alg(antisune.alg);
      expect(s.events[0]).toMatchObject({ type: 'look-end', reached: false, followed: false });
      expect(s.events[1]).toEqual({ type: 'look-start', step: 'oll-corners', name: 'Antisune' });
    });
  });

  describe('C: other case counts turning steps only', () => {
    it("Aa in the blue hold: B L' R' L is not E (only 2 of E's turning steps)", () => {
      const aa = algorithmFor('pll', 'Aa');
      const s = new Session(caseState(aa, LL_FRAMES[2])).turns(our("B L' R' L"));
      const t = s.tracker;
      if (t.kind === 'ready' || t.kind === 'following') {
        expect(t.wrong?.otherCase?.name ?? null).not.toBe('E');
      }
    });

    it("E is not named after x' R U' (only 2 turning steps), and is after R'", () => {
      // From the Aa case (green), play E's first 4 written steps (x', R, U', R'): 3 turning.
      const aa = algorithmFor('pll', 'Aa');
      const e = algorithmFor('pll', 'E');
      for (const frame of LL_FRAMES) {
        const s = new Session(caseState(aa, frame));
        const steps = parseAlg(e.alg, frame).steps;
        steps.slice(0, 3).forEach((st) => s.turns(st.turns));
        const two = s.tracker;
        if (two.kind === 'ready' || two.kind === 'following') {
          expect(two.wrong?.otherCase ?? null).not.toBe(e);
        }
        s.turns(steps[3].turns);
        const three = s.tracker;
        expect(three.kind === 'ready' || three.kind === 'following').toBe(true);
        if (three.kind === 'ready' || three.kind === 'following') {
          expect(three.wrong?.otherCase).toBe(e);
        }
      }
    });
  });

  describe('D: undo cancels commuting turns', () => {
    it("Sune: R U F L' R' L R is one wrong turn (F'), not off", () => {
      const s = new Session(caseState(sune)).alg("R U F L' R' L R");
      expect(following(s).wrong?.undo).toEqual(our("F'"));
      expect(s.tracker.kind).toBe('following');
    });
  });
});

describe('helper polish: other case needs 2 or more turns since the last full step', () => {
  it('Sune, red in front: R U then the slip B is a plain wrong turn', () => {
    const red = LL_FRAMES[3];
    expect(red.F).toBe('R');
    const s = new Session(caseState(sune, red)).alg('R U', red);
    expect(following(s).wrong).toBeNull();
    s.alg('B', red);
    expect(following(s).wrong).not.toBeNull();
    expect(following(s).wrong?.otherCase).toBeNull();
  });

  it("Antisune case, Sune's first 3 steps: still names Sune (U is partway, R' is the 2nd turn)", () => {
    const s = new Session(caseState(antisune)).alg("R U R'");
    expect(following(s).look.sinceStep).toBe(2);
    expect(following(s).wrong?.otherCase).toBe(sune);
  });

  it('a single slip after any number of correct steps never names another case', () => {
    const faces = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
    const slips: FaceTurn[] = faces.flatMap((face) =>
      ([1, 2, 3] as const).map((amount) => ({ face, amount })),
    );
    let wrongSeen = 0;
    for (const a of ALGORITHMS) {
      for (const frame of LL_FRAMES) {
        const steps = parseAlg(a.alg, frame).steps;
        for (let k = 0; k <= Math.min(4, steps.length - 1); k++) {
          for (const slip of slips) {
            const s = new Session(caseState(a, frame));
            steps.slice(0, k).forEach((st) => s.turns(st.turns));
            s.turn(slip);
            const t = s.tracker;
            if ((t.kind === 'ready' || t.kind === 'following') && t.wrong) {
              wrongSeen++;
              expect(t.look.sinceStep).toBe(1);
              expect(t.wrong.otherCase).toBeNull();
            }
          }
        }
      }
    }
    expect(wrongSeen).toBeGreaterThan(5000);
  });

  it('a partway turn counts towards the 2 turns, a full step resets them', () => {
    const ua = algorithmFor('pll', 'Ua');
    const s = new Session(caseState(ua)).turns(our('R2'));
    expect(following(s).look.sinceStep).toBe(1);
    s.turns(our('L2'));
    expect(following(s).look.sinceStep).toBe(0);
  });
});

describe("Charles's Ja", () => {
  it('is the new algorithm, followed cleanly in every hold', () => {
    const ja = algorithmFor('pll', 'Ja');
    expect(ja.alg).toBe("R' U L' U2 R U' R' U2 R L");
    for (const frame of LL_FRAMES) {
      const s = new Session(caseState(ja, frame)).alg(ja.alg, frame);
      expect(s.events.find((e) => e.type === 'look-end')).toEqual({
        type: 'look-end',
        reached: true,
        followed: true,
        wrongTurns: 0,
      });
    }
  });
});

describe('pauseTracker (a 5-second pause)', () => {
  /** Sune started, then 9 wrong turns that don't cancel: off, with F2L broken. */
  const offSession = () => {
    const s = new Session(caseState(sune)).alg('R U').turns(our('F R F R F R F R F'));
    expect(s.tracker.kind).toBe('off');
    expect(f2lDone(s.cube)).toBe(false);
    return s;
  };

  it('from off with F2L broken: idle, and the look ends unreached and unfollowed', () => {
    const s = offSession();
    const r = pauseTracker(s.tracker, s.cube);
    expect(r.tracker.kind).toBe('idle');
    expect(r.events).toEqual([
      { type: 'look-end', reached: false, followed: false, wrongTurns: 1 },
    ]);
  });

  it('from off with a state that has F2L done and an OLL case: ready for that case', () => {
    const s = offSession();
    const r = pauseTracker(s.tracker, caseState(algorithmFor('oll-corners', 'Antisune')));
    expect(r.tracker).toMatchObject({ kind: 'ready', algorithm: { name: 'Antisune' } });
    expect(r.events.map((e) => e.type)).toEqual(['look-end', 'look-start']);
    expect(r.events[1]).toEqual({ type: 'look-start', step: 'oll-corners', name: 'Antisune' });
  });

  it('from ready, following (also wrong), idle, aligned and solved: the same tracker, no events', () => {
    const check = (t: Tracker, state: CubeState) => {
      const r = pauseTracker(t, state);
      expect(r.tracker).toBe(t);
      expect(r.events).toEqual([]);
    };
    const ready = new Session(caseState(sune));
    expect(ready.tracker.kind).toBe('ready');
    check(ready.tracker, ready.cube);
    const following = new Session(caseState(sune)).alg('R U');
    expect(following.tracker.kind).toBe('following');
    check(following.tracker, following.cube);
    following.turns(our('F'));
    expect(following.tracker).toMatchObject({ kind: 'following', wrong: expect.anything() });
    check(following.tracker, following.cube);
    const idle = startTracker(applyAlg(SOLVED, 'R'));
    expect(idle.kind).toBe('idle');
    check(idle, applyAlg(SOLVED, 'R'));
    const aligned = startTracker(applyAlg(SOLVED, 'D'));
    expect(aligned.kind).toBe('aligned');
    check(aligned, applyAlg(SOLVED, 'D'));
    const solved = startTracker(SOLVED);
    expect(solved.kind).toBe('solved');
    check(solved, SOLVED);
  });
});
