import { describe, expect, it } from 'vitest';
import { ALGORITHMS } from '../core/algorithms';
import { parseFaceTurn } from '../core/cube';
import { seededRandom, turnsOf } from '../core/f2l.fixture';
import { LL_FRAMES } from '../core/moves';
import { newSolver, randomTurns } from '../core/solver.fixture';
import { stagesDone } from '../core/stages';
import type { SavedSolve } from '../data/solve';
import { extraInfo } from './extraInfo';
import { solveDetails } from './historyDetails';
import { record } from './recordSolve.fixture';
import { triesOf } from './solveFacts';
import { reviewSteps } from './solveReview';
import { solveText } from './solveText';

// Last solve, the solve page, Extra info, the open History row and Copy each show the steps of a
// solve their own way. They must always be the same steps, in the same order, with the same mistakes.

/** A solve of Charles's with two mistakes in PLL, the first of which also lost the cross. */
const TWO_MISTAKES = `D' D' B R U' F' U' U F U' U' F' B U' B D' B' D' B D' B' D' D' F' D' F D' F' F D' L' D L D' D' L'
D' D' L D' L' D L R D R' D' B' D' D' B D' D' B' D B D' D' R' D R D' D' R' D' D' R D' R' D R D' F
L D L' D' F' L D' D' L' D' L D' L' D' D' L' D' D' L D' D' L' L D L' D' D L' L' D L' D' D L D' L'
D' L B' L' B D' D' R D F D' F' R' B D' D' B' D' B D' B' D' D' B' D' L' B D B' D' B' L B' B' D'
B' D' B D B' L' L B D B R' B' R D' D' F D L D' L' F' D' L B R' B' L' B R B' D' D' R' D' D' R D'
D' R' B R D R' D' R' B' R' R' D' D' L D' L D L D L D' L' D' L' L' D`;

const text = (stage: string, mistake: boolean) =>
  stage.toUpperCase() + (mistake ? ' (mistake)' : '');

const lastSolve = (solve: SavedSolve) => triesOf(solve)!.map((t) => text(t.stage, t.mistake));

const solvePage = (solve: SavedSolve) =>
  reviewSteps(solve)
    .filter((step) => step.main)
    .map((step) =>
      text(
        step.stage,
        step.marks.some((mark) => mark.text === 'Mistake'),
      ),
    );

/** The lines of Extra info, with the pairs and the looks of a step taken together. */
function allTurns(solve: SavedSolve): string[] {
  const steps: { stage: string; mistake: boolean }[] = [];
  for (const { name } of extraInfo(solve).lines) {
    const stage = name.startsWith('Pair') ? 'F2L' : /^\w+/.exec(name)![0];
    if (steps.at(-1)?.stage !== stage) steps.push({ stage, mistake: false });
    if (name.endsWith(', mistake')) steps.at(-1)!.mistake = true;
  }
  return steps.map((step) => text(step.stage, step.mistake));
}

const historyRow = (solve: SavedSolve) =>
  solveDetails(solve).map((block) => text(block.name.replace(', mistake', ''), block.wrong));

/** Copy names every try only when there was a mistake. */
const copied = (solve: SavedSolve) =>
  /^Steps: (.+)$/m
    .exec(solveText(solve, 1))?.[1]
    .split(', ')
    .map((step) =>
      step
        .toUpperCase()
        .replace('MISTAKE', 'mistake')
        .replace(/ [^ ]+$/, ''),
    );

/** A skip has no turns, so Extra info has no line for it. */
const withTurns = (solve: SavedSolve) =>
  triesOf(solve)!
    .filter((t) => t.turns.length > 0)
    .map((t) => text(t.stage, t.mistake));

function expectSameSteps(solve: SavedSolve) {
  const steps = lastSolve(solve);
  expect(solvePage(solve)).toEqual(steps);
  expect(historyRow(solve)).toEqual(steps);
  if (steps.some((step) => step.includes('mistake'))) expect(copied(solve)).toEqual(steps);
  expect(allTurns(solve)).toEqual(withTurns(solve));
}

describe('every page shows the same steps', () => {
  it('of a solve with two mistakes in PLL', () => {
    const solve = record(TWO_MISTAKES.split(/\s+/).map((turn) => parseFaceTurn(turn)!));
    expect(lastSolve(solve)).toEqual([
      ...['CROSS', 'F2L', 'OLL', 'PLL (mistake)'],
      ...['CROSS', 'F2L', 'OLL', 'PLL (mistake)'],
      ...['F2L', 'OLL', 'PLL'],
    ]);
    expectSameSteps(solve);
  });

  it.each(Array.from({ length: 200 }, (_, i) => i + 1))('of random solve %i', (seed) => {
    const random = seededRandom(seed);
    const solver = newSolver(random);
    solver.solveF2l();
    for (let slips = seed % 3; slips >= 0; slips--) {
      solver.solveTo(2 + Math.floor(random() * 2));
      if (random() < 0.3) {
        // All of a wrong algorithm.
        const { alg } = ALGORITHMS[Math.floor(random() * ALGORITHMS.length)];
        solver.play(turnsOf(alg, LL_FRAMES[Math.floor(random() * 4)]));
      } else {
        solver.play(solver.nextStep().slice(0, Math.floor(random() * 8)));
        solver.play(randomTurns(random, Math.floor(random() * 10)));
      }
      solver.solveF2l();
    }
    solver.solveTo(4);
    // A slip can solve the cube.
    const solvedAt = solver.states.findIndex((state) => stagesDone(state) === 4);
    expectSameSteps(record(solver.all.slice(0, solvedAt + 1), solver.start));
  });
});
