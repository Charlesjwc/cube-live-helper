import { SOLVED, applyTurn, type FaceTurn } from '../core/cube';
import { applyTurns } from '../core/f2l.fixture';
import { invertTurns } from '../core/moves';
import { NO_PENALTY } from '../core/timer';
import type { SavedSolve } from '../data/solve';
import { makeSolve } from '../data/testSolve.fixture';
import { SolveRecorder } from './solveRecorder';

/**
 * The saved solve of these turns, one every 100 ms, recorded as the app does it. `from` is the
 * cube at the start; without it, the turns solve the cube.
 */
export function record(
  turns: FaceTurn[],
  from = applyTurns(SOLVED, invertTurns(turns)),
): SavedSolve {
  const recorder = new SolveRecorder();
  recorder.start(0, true, from);
  let state = from;
  turns.forEach((turn, i) => {
    state = applyTurn(state, turn);
    recorder.turn({ turn, hostTime: (i + 1) * 100, cubeTime: null, state });
  });
  const timeMs = turns.length * 100;
  const fields = recorder.finish(
    {
      startedAt: 0,
      endedAt: timeMs,
      timeMs,
      inspectionMs: null,
      penalty: NO_PENALTY,
      stoppedBy: 'space',
    },
    state,
  )!;
  return makeSolve(0, fields);
}
