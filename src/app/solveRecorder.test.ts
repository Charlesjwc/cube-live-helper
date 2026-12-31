import { describe, expect, it } from 'vitest';
import {
  SOLVED,
  applyAlg,
  applyTurn,
  formatFaceTurn,
  parseFaceTurn,
  type CubeState,
} from '../core/cube';
import { invertTurns } from '../core/moves';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from '../core/knownSolve.fixture';
import type { TimedTry } from '../core/timedTries';
import { NO_PENALTY, type Result } from '../core/timer';
import { makeSolve } from '../data/testSolve.fixture';
import { SolveRecorder } from './solveRecorder';
import { triesOf } from './solveFacts';

const SOLUTION = [CROSS, F2L, OLL, PLL].join(' ');
const scrambled = applyAlg(SOLVED, SCRAMBLE);
const STARTED_AT = 1000;

/**
 * Start recording at STARTED_AT and play `alg` from `start`, one turn every 100 ms (the first
 * at 1100). Returns the recorder, the state after the last turn and each turn's result.
 */
function play(alg: string, start: CubeState = scrambled, recorder = new SolveRecorder()) {
  recorder.start(STARTED_AT, true, start);
  let state = start;
  const results = alg
    .split(' ')
    .filter(Boolean)
    .map((text, i) => {
      const turn = parseFaceTurn(text)!;
      state = applyTurn(state, turn);
      const hostTime = STARTED_AT + (i + 1) * 100;
      return recorder.turn({ turn, hostTime, cubeTime: null, state });
    });
  return { recorder, state, results };
}

/** The turns that undo `alg`. */
const invert = (alg: string) =>
  invertTurns(alg.split(' ').map((text) => parseFaceTurn(text)!))
    .map(formatFaceTurn)
    .join(' ');

const result = (extra: Partial<Result>): Result => ({
  startedAt: STARTED_AT,
  endedAt: STARTED_AT + 5000,
  timeMs: 5000,
  inspectionMs: null,
  penalty: NO_PENALTY,
  stoppedBy: 'space',
  ...extra,
});

/** Where each step of these tries ended, as in the saved splits. */
const ends = (tries: TimedTry[]) =>
  Object.fromEntries(
    tries.map(({ stage, end, moves }) => [stage, end === null ? null : { at: end, moves }]),
  );

describe('SolveRecorder', () => {
  it('fills in live splits as stages are reached', () => {
    const { results } = play(SOLUTION);
    expect(ends(results[0]!.tries)).toEqual({ cross: { at: 100, moves: 1 }, f2l: null });
    expect(ends(results[3]!.tries).f2l).toEqual({ at: 400, moves: 3 });
    expect(ends(results.at(-1)!.tries)).toEqual({
      cross: { at: 100, moves: 1 },
      f2l: { at: 400, moves: 3 },
      oll: { at: 1100, moves: 7 },
      pll: { at: 2500, moves: 14 },
    });
  });

  it('gives live pairs and OLL steps that agree with the saved solve', () => {
    const { recorder, results } = play(SOLUTION);
    // Three pairs are home when the cross finishes; the fourth is not in yet.
    expect(results[0]!.tries[1].parts[2]).toMatchObject({ part: 'pair3', end: 100, moves: 0 });
    expect(results[0]!.tries[1].parts[3]).toMatchObject({ part: 'pair4', start: 100, end: null });
    const last = results.at(-1)!.tries;
    expect(last[2].parts[1]).toMatchObject({ part: 'ollCorners', end: 1100, moves: 7 });
    const fields = recorder.finish(result({ stoppedBy: 'cube' }), SOLVED)!;
    expect(triesOf(makeSolve(0, fields))).toEqual(last);
  });

  it('gives no pairs and OLL steps after a resync', () => {
    const { recorder, state } = play(CROSS);
    recorder.resync(state);
    const turn = parseFaceTurn('L')!;
    const r = recorder.turn({
      turn,
      hostTime: STARTED_AT + 200,
      cubeTime: null,
      state: applyTurn(state, turn),
    })!;
    expect(r.tries.flatMap((t) => t.parts)).toEqual([]);
    expect(ends(r.tries).cross).toEqual({ at: 100, moves: 1 });
  });

  it('reports the solving turn time, and only on that turn', () => {
    const { results } = play(SOLUTION);
    expect(results.slice(0, -1).every((r) => r!.solvedAt === null)).toBe(true);
    expect(results.at(-1)!.solvedAt).toBe(STARTED_AT + 2500);
  });

  it('saves the turns, splits and the solving turn time when the cube stops it', () => {
    const { recorder } = play(SOLUTION);
    const fields = recorder.finish(result({ stoppedBy: 'cube', timeMs: 2510 }), SOLVED)!;
    expect(fields.cubeConnected).toBe(true);
    expect(fields.timeMs).toBe(2500);
    expect(fields.penalty).toEqual(NO_PENALTY);
    expect(fields.turns.slice(0, 2)).toEqual([
      { turn: 'F2', at: 100 },
      { turn: 'L', at: 200 },
    ]);
    expect(fields.splits!.pll).toEqual({ at: 2500, moves: 14 });
    expect(fields.resynced).toBe(false);
    expect(fields.startFacelets).toHaveLength(54);
    expect(recorder.recording).toBe(false);
  });

  describe('stopping with space', () => {
    const turnsOf = (alg: string) => alg.split(' ').filter(Boolean);
    const allBut = (n: number) => turnsOf(SOLUTION).slice(0, -n).join(' ');

    it('adds nothing on a solved cube', () => {
      const { recorder, state } = play(SOLUTION);
      expect(recorder.finish(result({}), state)!.penalty).toEqual(NO_PENALTY);
    });

    it('adds +2 one turn away', () => {
      const { recorder, state } = play(allBut(1));
      expect(recorder.finish(result({}), state)!.penalty).toEqual({ plus2s: 1, dnf: false });
    });

    it('gives DNF two turns away', () => {
      const { recorder, state } = play(allBut(2));
      expect(recorder.finish(result({}), state)!.penalty).toEqual({ plus2s: 0, dnf: true });
    });

    it('adds up with an inspection +2 to make +4', () => {
      const { recorder, state } = play(allBut(1));
      const fields = recorder.finish(result({ penalty: { plus2s: 1, dnf: false } }), state)!;
      expect(fields.penalty).toEqual({ plus2s: 2, dnf: false });
    });

    it('keeps the keyboard time', () => {
      const { recorder, state } = play(allBut(1));
      expect(recorder.finish(result({ timeMs: 4321 }), state)!.timeMs).toBe(4321);
    });
  });

  describe('stopping only with space', () => {
    const withoutPll = [CROSS, F2L, OLL].join(' ');
    const beforeOll = applyAlg(SOLVED, invert(withoutPll));
    const stop = (alg: string, start = scrambled) => {
      const { recorder, state } = play(alg, start);
      return recorder.finish(result({}), state)!;
    };

    it('ends the last step at the press, and leaves the others', () => {
      const { splits, timeMs, penalty } = stop(SOLUTION);
      expect(timeMs).toBe(5000);
      expect(penalty).toEqual(NO_PENALTY);
      expect(splits!.oll).toEqual({ at: 1100, moves: 7 });
      expect(splits!.pll).toEqual({ at: 5000, moves: 14 });
    });

    it('counts turns after the cube was solved as not solved', () => {
      expect(stop(`${SOLUTION} U`)).toMatchObject({
        penalty: { plus2s: 1, dnf: false },
        splits: { pll: { at: 5000, moves: 14 } },
      });
      expect(stop(`${SOLUTION} U R`).penalty).toEqual({ plus2s: 0, dnf: true });
      expect(stop(`${SOLUTION} U U'`).penalty).toEqual(NO_PENALTY);
    });

    it('keeps a PLL skip, with the time until the press', () => {
      expect(stop(withoutPll, beforeOll).splits).toMatchObject({
        oll: { at: 1100 },
        pll: { at: 5000, moves: 0 },
      });
      const uAfter = applyAlg(SOLVED, invert(`${withoutPll} D2`));
      const { recorder, results, state } = play(`${withoutPll} D D`, uAfter);
      expect(results.at(-1)!.tries.at(-1)!.turns.map(formatFaceTurn)).toEqual(['D', 'D']);
      expect(recorder.finish(result({}), state)!.splits!.pll).toEqual({ at: 5000, moves: 1 });
    });

    it('fills in the stages of a missed last turn, and still ends at the press', () => {
      const { recorder } = play(SOLUTION.split(' ').slice(0, -1).join(' '));
      recorder.resync(SOLVED);
      expect(ends(recorder.live())).toMatchObject({
        oll: { at: 1100 },
        pll: { at: 2400, moves: 0 },
      });
      const { splits, timeMs, penalty } = recorder.finish(result({}), SOLVED)!;
      expect({ timeMs, penalty }).toEqual({ timeMs: 5000, penalty: NO_PENALTY });
      expect(splits!.pll).toEqual({ at: 5000, moves: 0 });
    });

    it('keeps turns after the cube was solved out of the last layer', () => {
      const looks = stop(SOLUTION).lastLayer!;
      expect(looks.map((l) => l.name)).toEqual(['Sune', 'T']);
      expect(stop(`${SOLUTION} ${PLL} ${PLL}`).lastLayer).toEqual(looks);
    });

    it('stops at the solving turn with "My cube is solved", and still knows every turn', () => {
      const { recorder, state } = play(SOLUTION);
      expect(recorder.markSolved(9000)).toBe(3500);
      const saved = recorder.finish(result({ stoppedBy: 'cube' }), state)!;
      expect(saved).toMatchObject({ timeMs: 2500, resynced: false, splits: { pll: { at: 2500 } } });
    });

    it('keeps the stages a check filled in with "My cube is solved"', () => {
      const { recorder } = play(SOLUTION.split(' ').slice(0, -1).join(' '));
      recorder.resync(SOLVED);
      expect(recorder.markSolved(9000)).toBe(3400);
      expect(ends(recorder.live()).pll).toEqual({ at: 2400, moves: 0 });
    });
  });

  it('puts a first turn that started the timer at 0', () => {
    const recorder = new SolveRecorder();
    const start = applyAlg(SOLVED, invert("D R D'"));
    recorder.start(STARTED_AT, true, start, true);
    let state = start;
    // The cube's own clock says the first turn was a little earlier than the computer got it.
    [0, 540, 1000].forEach((cubeTime, i) => {
      const turn = parseFaceTurn(['D', 'R', "D'"][i])!;
      state = applyTurn(state, turn);
      const hostTime = STARTED_AT + [0, 500, 1010][i];
      recorder.turn({ turn, hostTime, cubeTime, state });
    });
    const fields = recorder.finish(result({ stoppedBy: 'cube', timeMs: 1010 }), SOLVED)!;
    expect(fields.turns[0].at).toBe(0);
    expect(fields.timeMs).toBe(fields.turns[2].at);
    expect(fields.timeMs).toBeGreaterThan(980);
  });

  it('marks the solve resynced', () => {
    const { recorder, state } = play(CROSS);
    expect(recorder.resync(state)).toBeNull();
    expect(recorder.finish(result({}), state)!.resynced).toBe(true);
  });

  it('stops at the last turn when a resync lands on solved', () => {
    // The final turn was lost: the last recorded turn is the one before it, at 2400.
    const allButLast = SOLUTION.split(' ').slice(0, -1).join(' ');
    const { recorder } = play(allButLast);
    expect(recorder.resync(SOLVED)).toBe(STARTED_AT + 2400);
    const fields = recorder.finish(result({ stoppedBy: 'cube', timeMs: 2400 }), SOLVED)!;
    expect(fields.timeMs).toBe(2400);
    expect(fields.resynced).toBe(true);
    // PLL was never reached by a recorded turn: it ends at the final time with 0 moves.
    expect(fields.splits!.oll).toEqual({ at: 1100, moves: 7 });
    expect(fields.splits!.pll).toEqual({ at: 2400, moves: 0 });
    expect(fields.penalty).toEqual(NO_PENALTY);
  });

  it('stops at the start when a resync lands on solved before any turn', () => {
    const recorder = new SolveRecorder();
    recorder.start(STARTED_AT, true, scrambled);
    expect(recorder.resync(SOLVED)).toBe(STARTED_AT);
    const fields = recorder.finish(result({ stoppedBy: 'cube', timeMs: 0 }), SOLVED)!;
    expect(Object.values(fields.splits!)).toEqual(Array(4).fill({ at: 0, moves: 0 }));
  });

  it('does not stop on a solved cube when told not to; space then saves the full time', () => {
    const { recorder } = play(`${CROSS} ${F2L}`);
    expect(recorder.resync(SOLVED, false)).toBeNull();
    const fields = recorder.finish(result({ timeMs: 30_000 }), SOLVED)!;
    expect(fields.timeMs).toBe(30_000);
    expect(fields.penalty).toEqual(NO_PENALTY);
    expect(fields.resynced).toBe(true);
    // The stages finished while disconnected have no known times.
    expect(fields.splits!.f2l).toEqual({ at: 400, moves: 3 });
    expect(fields.splits!.oll).toBeNull();
    expect(fields.splits!.pll).toBeNull();
  });

  it('leaves unreached stages null after a resync that does not solve', () => {
    const { recorder, state } = play(CROSS);
    recorder.resync(state);
    expect(recorder.finish(result({}), state)!.splits!.pll).toBeNull();
  });

  it('does not record a cube that is solved at the start', () => {
    const recorder = new SolveRecorder();
    recorder.start(STARTED_AT, true, SOLVED);
    expect(recorder.recording).toBe(false);
    expect(
      recorder.turn({ turn: parseFaceTurn('R')!, hostTime: 0, cubeTime: null, state: SOLVED }),
    ).toBeNull();
    expect(recorder.finish(result({}), SOLVED)).toBeNull();
  });

  it('does not record without a connected cube or a known state', () => {
    const recorder = new SolveRecorder();
    recorder.start(STARTED_AT, false, scrambled);
    expect(recorder.recording).toBe(false);
    recorder.start(STARTED_AT, true, null);
    expect(recorder.recording).toBe(false);
  });

  it('ignores a resync when not recording', () => {
    const recorder = new SolveRecorder();
    expect(recorder.resync(SOLVED)).toBeNull();
    const { state } = play(CROSS, scrambled, recorder);
    expect(recorder.finish(result({}), state)!.resynced).toBe(false);
  });

  describe('last-layer looks', () => {
    // The known solve: cross 1 turn (index 0), F2L 3 (1-3), Sune 7 (4-10), T perm 14 (11-24).
    it('records Sune then T perm, followed, with green in front', () => {
      const { recorder } = play(SOLUTION);
      const fields = recorder.finish(result({ stoppedBy: 'cube' }), SOLVED)!;
      expect(fields.lastLayer).toEqual([
        {
          step: 'oll-corners',
          name: 'Sune',
          front: 'green',
          startTurn: 3,
          endTurn: 10,
          wrongTurns: 0,
          followed: true,
        },
        {
          step: 'pll',
          name: 'T',
          front: 'green',
          startTurn: 10,
          endTurn: 24,
          wrongTurns: 0,
          followed: true,
        },
      ]);
    });

    it('counts a wrong turn and its undo', () => {
      const ollTurns = OLL.split(' ');
      const alg = [
        CROSS,
        F2L,
        ollTurns.slice(0, 2).join(' '),
        "F F'",
        ollTurns.slice(2).join(' '),
        PLL,
      ].join(' ');
      const { recorder } = play(alg);
      const looks = recorder.finish(result({ stoppedBy: 'cube' }), SOLVED)!.lastLayer!;
      expect(looks.map((l) => [l.name, l.wrongTurns, l.followed])).toEqual([
        ['Sune', 1, true],
        ['T', 0, true],
      ]);
      // Two more turns in OLL: it ends at 12, and PLL ends at 26.
      expect(looks[0].endTurn).toBe(12);
      expect(looks[1].endTurn).toBe(26);
    });

    it('keeps an unfinished PLL look with endTurn null when stopped with space', () => {
      const pllTurns = PLL.split(' ');
      const alg = [CROSS, F2L, OLL, pllTurns.slice(0, 5).join(' ')].join(' ');
      const { recorder, state } = play(alg);
      const looks = recorder.finish(result({}), state)!.lastLayer!;
      expect(looks).toHaveLength(2);
      expect(looks[1]).toEqual({
        step: 'pll',
        name: 'T',
        front: 'green',
        startTurn: 10,
        endTurn: null,
        wrongTurns: 0,
        followed: false,
      });
    });

    it('a resync closes the open look and records new ones from the cube state', () => {
      const ollTurns = OLL.split(' ');
      const { recorder, state } = play([CROSS, F2L, ollTurns.slice(0, 3).join(' ')].join(' '));
      // The cube's stickers say something else: say the OLL was in fact already done.
      const afterOll = applyAlg(applyAlg(scrambled, [CROSS, F2L].join(' ')), OLL);
      recorder.resync(afterOll);
      // From there, the T perm.
      let s = afterOll;
      PLL.split(' ').forEach((text, i) => {
        const turn = parseFaceTurn(text)!;
        s = applyTurn(s, turn);
        recorder.turn({ turn, hostTime: STARTED_AT + 2000 + i * 100, cubeTime: null, state: s });
      });
      const looks = recorder.finish(result({ stoppedBy: 'cube' }), s)!.lastLayer!;
      expect(state).not.toEqual(afterOll);
      expect(looks[0]).toEqual({
        step: 'oll-corners',
        name: 'Sune',
        front: 'green',
        startTurn: 3,
        endTurn: null,
        wrongTurns: 0,
        followed: false,
      });
      // The T perm read at the resync opens a look at the last recorded turn (index 6).
      expect(looks).toHaveLength(2);
      expect(looks[1]).toEqual({
        step: 'pll',
        name: 'T',
        front: 'green',
        startTurn: 6,
        endTurn: 20,
        wrongTurns: 0,
        followed: true,
      });
    });

    it('looks after a resync are recorded from the restarted tracker', () => {
      const { recorder } = play(CROSS);
      // Resync to a state where F2L is one turn from done.
      const nearF2l = applyAlg(scrambled, [CROSS, F2L].join(' ').split(' ').slice(0, -1).join(' '));
      recorder.resync(nearF2l);
      let s = nearF2l;
      const rest = [F2L.split(' ').at(-1)!, OLL, PLL].join(' ').split(' ');
      rest.forEach((text, i) => {
        const turn = parseFaceTurn(text)!;
        s = applyTurn(s, turn);
        recorder.turn({ turn, hostTime: STARTED_AT + 500 + i * 100, cubeTime: null, state: s });
      });
      const looks = recorder.finish(result({ stoppedBy: 'cube' }), s)!.lastLayer!;
      // CROSS was turn 0; the F2L-finishing turn is index 1 after the resync.
      expect(looks.map((l) => [l.name, l.startTurn, l.endTurn, l.followed])).toEqual([
        ['Sune', 1, 8, true],
        ['T', 8, 22, true],
      ]);
    });

    it('a case already on the cube when the timer starts opens at -1', () => {
      const afterF2l = applyAlg(scrambled, [CROSS, F2L].join(' '));
      const { recorder } = play([OLL, PLL].join(' '), afterF2l);
      const looks = recorder.finish(result({ stoppedBy: 'cube' }), SOLVED)!.lastLayer!;
      expect(looks.map((l) => [l.name, l.startTurn, l.endTurn, l.followed])).toEqual([
        ['Sune', -1, 6, true],
        ['T', 6, 20, true],
      ]);
    });

    it('a resync before any turn that lands on a case opens it at -1', () => {
      const recorder = new SolveRecorder();
      recorder.start(STARTED_AT, true, scrambled);
      const afterOll = applyAlg(applyAlg(scrambled, [CROSS, F2L].join(' ')), OLL);
      recorder.resync(afterOll);
      const looks = recorder.finish(result({}), afterOll)!.lastLayer!;
      expect(looks).toEqual([
        {
          step: 'pll',
          name: 'T',
          front: null,
          startTurn: -1,
          endTurn: null,
          wrongTurns: 0,
          followed: false,
        },
      ]);
    });

    it('a failure in following the last layer never stops the timing', () => {
      const { recorder } = play(CROSS);
      // A broken tracker value: trackTurn throws on it.
      (recorder as unknown as { looks: { tracker: unknown } }).looks.tracker = {
        kind: 'following',
      };
      const turn = parseFaceTurn('L')!;
      const s = applyTurn(applyAlg(scrambled, CROSS), turn);
      const errors: unknown[] = [];
      const original = console.error;
      console.error = (...a: unknown[]) => void errors.push(a);
      try {
        const r = recorder.turn({ turn, hostTime: STARTED_AT + 200, cubeTime: null, state: s });
        expect(r).not.toBeNull();
        expect(ends(r!.tries).cross).toEqual({ at: 100, moves: 1 });
      } finally {
        console.error = original;
      }
      expect(errors).toHaveLength(1);
      expect(recorder.finish(result({}), s)!.lastLayer).toEqual([]);
    });

    it('doing another algorithm is saved as not followed, and the next case starts', () => {
      // After F2L, U2 and then Antisune's turns (our letters, green): L D2 L' D' L D' L'.
      // That is wrong for Sune from its second step. It doesn't solve the OLL (it leaves an
      // Antisune), so the Sune look ends not reached, and an Antisune look starts.
      const alg = [CROSS, F2L, "D2 L D2 L' D' L D' L'"].join(' ');
      const { recorder, state } = play(alg);
      const looks = recorder.finish(result({}), state)!.lastLayer!;
      expect(looks[0]).toMatchObject({
        step: 'oll-corners',
        name: 'Sune',
        followed: false,
        endTurn: null,
        wrongTurns: 1,
      });
      expect(looks[1]).toMatchObject({ name: 'Antisune', startTurn: 11, endTurn: null });
    });

    it('starts empty for every solve', () => {
      const recorder = new SolveRecorder();
      play(SOLUTION, scrambled, recorder);
      recorder.finish(result({ stoppedBy: 'cube' }), SOLVED);
      play(CROSS, scrambled, recorder);
      expect(recorder.finish(result({}), SOLVED)!.lastLayer).toEqual([]);
    });
  });

  describe('a pause off the algorithm', () => {
    // Sune's first two turns, then 9 wrong turns that don't cancel: off (F2L broken). Then one
    // more wrong-turn undo, either right away or after a pause.
    const ollTurns = OLL.split(' ');
    const offPart = [CROSS, F2L, ollTurns.slice(0, 2).join(' '), 'F R F R F R F R F'].join(' ');

    /** Play `alg`, one turn every 100 ms, with `gapMs` before the last turn. */
    function playWithGap(alg: string, gapMs: number) {
      const recorder = new SolveRecorder();
      recorder.start(STARTED_AT, true, scrambled);
      let state = scrambled;
      let at = STARTED_AT;
      const texts = alg.split(' ').filter(Boolean);
      texts.forEach((text, i) => {
        const turn = parseFaceTurn(text)!;
        state = applyTurn(state, turn);
        at += i === texts.length - 1 ? gapMs : 100;
        recorder.turn({ turn, hostTime: at, cubeTime: null, state });
      });
      // The tracker and looks are private: read them for the test.
      const { looks: inside } = recorder as unknown as {
        looks: {
          tracker: { kind: string };
          looks: { name: string; endTurn: number | null; followed: boolean; wrongTurns: number }[];
        };
      };
      return { recorder, state, inside };
    }

    it('a turn 5 s or more after the last ends the off look there, and starts over', () => {
      const { inside } = playWithGap(`${offPart} F'`, 6000);
      // The off look ended at the turn before the gap (not reached: F2L is broken), and the
      // tracker started over: idle, as on the screen.
      expect(inside.looks).toEqual([
        expect.objectContaining({ name: 'Sune', endTurn: null, followed: false, wrongTurns: 1 }),
      ]);
      expect(inside.tracker.kind).toBe('idle');
    });

    it('the same turns less than 5 s apart stay off, with the look still open', () => {
      const { inside } = playWithGap(`${offPart} F'`, 4900);
      expect(inside.looks).toEqual([]);
      expect(inside.tracker.kind).toBe('off');
    });

    it('after the pause, the next look starts once F2L is back, as on the screen', () => {
      // Undo every wrong turn and the two Sune turns, after the pause, then solve as usual.
      const undo = "F' R' F' R' F' R' F' R' F'";
      const back = ollTurns
        .slice(0, 2)
        .reverse()
        .map((t) => (t.endsWith("'") ? t.slice(0, -1) : `${t}'`))
        .join(' ');
      const { recorder, inside } = playWithGap(`${offPart} ${undo} ${back} ${OLL} ${PLL}`, 100);
      void inside;
      const looksNoPause = recorder.finish(result({ stoppedBy: 'cube' }), SOLVED)!.lastLayer!;
      // Now the same with a pause right after going off.
      const recorder2 = new SolveRecorder();
      recorder2.start(STARTED_AT, true, scrambled);
      let state = scrambled;
      let at = STARTED_AT;
      const offCount = offPart.split(' ').length;
      `${offPart} ${undo} ${back} ${OLL} ${PLL}`.split(' ').forEach((text, i) => {
        const turn = parseFaceTurn(text)!;
        state = applyTurn(state, turn);
        at += i === offCount ? 6000 : 100;
        recorder2.turn({ turn, hostTime: at, cubeTime: null, state });
      });
      const looksPause = recorder2.finish(result({ stoppedBy: 'cube' }), SOLVED)!.lastLayer!;
      expect(looksPause.map((l) => [l.name, l.followed, l.endTurn !== null])).toEqual([
        ['Sune', false, false],
        ['Sune', true, true],
        ['T', true, true],
      ]);
      // Same looks as without the pause: the off look ends unreached either way.
      expect(looksPause).toEqual(looksNoPause);
    });
  });
});
