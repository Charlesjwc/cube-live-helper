import { STAGES } from '../core/stages';
import type { SavedSolve } from '../data/solve';
import { savedStartAndTurns } from './solveFacts';
import { type ReviewStep, crossStep, stageStep } from './reviewMain';
import { pairSteps } from './reviewPairs';
import { ollSteps, pllSteps } from './reviewLastLayer';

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
export function reviewSteps(solve: SavedSolve): ReviewStep[] {
  const { splits } = solve;
  if (!splits) return [];
  return STAGES.flatMap((stage) => {
    const parts = stage === 'f2l' ? pairSteps(solve) : stage === 'oll' ? ollSteps(solve) : [];
    if (stage === 'cross') return [crossStep(solve)];
    if (stage === 'pll') return pllSteps(solve);
    return [stageStep(solve, stage, parts), ...parts];
  });
}

/** The step that is open at first: the first one marked as wrong, otherwise the cross. */
export function firstOpen(steps: ReviewStep[]): number {
  return Math.max(
    0,
    steps.findIndex((step) => step.marks.some((mark) => mark.wrong)),
  );
}
