import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, parseFaceTurn, type CubeState } from '../core/cube';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from '../core/knownSolve.fixture';
import { NO_PENALTY, type Result } from '../core/timer';
import { SolveRecorder } from './solveRecorder';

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

const result = (extra: Partial<Result>): Result => ({
  startedAt: STARTED_AT,
  endedAt: STARTED_AT + 5000,
  timeMs: 5000,
  inspectionMs: null,
  penalty: NO_PENALTY,
  stoppedBy: 'space',
  ...extra,
});

describe('SolveRecorder', () => {
  it('fills in live splits as stages are reached', () => {
    const { results } = play(SOLUTION);
    expect(results[0]!.splits.cross).toEqual({ at: 100, moves: 1 });
    expect(results[0]!.splits.f2l).toBeNull();
    expect(results[3]!.splits.f2l).toEqual({ at: 400, moves: 3 });
    expect(results.at(-1)!.splits).toEqual({
      cross: { at: 100, moves: 1 },
      f2l: { at: 400, moves: 3 },
      oll: { at: 1100, moves: 7 },
      pll: { at: 2500, moves: 14 },
    });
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
});
