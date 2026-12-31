import type { SavedSolve } from '../data/solve';
import { savedStartAndTurns } from './solveFacts';
import { stepTries, type StepTry } from './solveTries';
import { type ReviewStep, crossStep, stageStep } from './reviewMain';
import { pairSteps } from './reviewPairs';
import { failedCase, ollSteps, pllSteps } from './reviewLastLayer';

/**
 * What the solve page shows: the steps of a saved solve with their times and marks, and for each
 * the case, the picture, the algorithms and one line that says what they mean. The page only draws
 * it (docs/CUBE_LOGIC.md section 10). Each kind of step has its own file: reviewMain.ts,
 * reviewPairs.ts and reviewLastLayer.ts.
 */

/** What is missing from a solve and why; null when everything is there. */
export function missingText(solve: SavedSolve): string | null {
  if (!solve.splits) return 'No cube: total time only';
  if (solve.resynced) {
    return 'Resynced: splits may be off. A turn was missed, so the pairs and your turns are not shown.';
  }
  if (!savedStartAndTurns(solve)) return 'The turns of this solve were not saved.';
  return null;
}

/** The steps of a solve, in order; none when it was timed without a cube. */
export const reviewSteps = (solve: SavedSolve): ReviewStep[] =>
  stepTries(solve).flatMap((t) => stepsOfTry(solve, t));

/** The main step of a try, and its pairs or OLL steps. */
export function stepsOfTry(solve: SavedSolve, t: StepTry): ReviewStep[] {
  if (t.stage === 'cross') return [crossStep(solve, t)];
  if (t.stage === 'pll') return pllSteps(solve, t);
  const parts = t.stage === 'f2l' ? pairSteps(solve, t) : ollSteps(solve, t);
  const step = stageStep(solve, t, parts);
  // An OLL with a mistake shows the case that went wrong.
  return [{ ...step, ...(t.stage === 'oll' ? failedCase(solve, t) : {}) }, ...parts];
}

/** The step that is open at first: the first one marked as wrong, otherwise the cross. */
export function firstOpen(steps: ReviewStep[]): number {
  return Math.max(
    0,
    steps.findIndex((step) => step.marks.some((mark) => mark.wrong)),
  );
}
