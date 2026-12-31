import { SUB_STAGES_OF } from '../core/timing';
import { moveMeans, skipCounts, subSplitMeans } from '../core/stats';
import { STAGES, type Stage } from '../core/stages';
import { formatTime } from '../core/timer';
import type { SavedSolve } from '../data/solve';
import { NOT_FINISHED, PART_NAMES, type ReviewStep } from './reviewMain';
import { reviewSteps } from './solveReview';
import { STAGE_NAMES } from './solveText';
import { afterSkip, crossReviewOf, subSplitsOf } from './solveFacts';
import { turnsText, uncapitalize } from './words';

/** What a row of the History page shows when you open it: a block for each main step. */

export interface DetailBlock {
  name: string;
  /** Its turns; a dash when it wasn't reached. */
  turns: string;
  rows: DetailRow[];
}

interface DetailRow {
  name: string;
  /** The case and what went wrong, with commas between them; `wrong` ones are marked. */
  words: { text: string; wrong: boolean }[];
  time: string;
}

/** The blocks of a solve; none when it was timed without a cube. */
export function solveDetails(solve: SavedSolve): DetailBlock[] {
  const { splits } = solve;
  if (!splits) return [];
  const steps = reviewSteps(solve);
  return STAGES.map((stage) => {
    const split = splits[stage];
    return {
      name: STAGE_NAMES[stage],
      turns: split ? turnsText(split.moves) : '—',
      rows:
        stage === 'cross'
          ? shortestRow(solve)
          : [...stepRows(steps, stage), ...(stage === 'pll' ? thenRow(solve) : [])],
    };
  });
}

function shortestRow(solve: SavedSolve): DetailRow[] {
  const review = crossReviewOf(solve);
  if (!review) return [];
  const words = [{ text: turnsText(review.shortest.length), wrong: false }];
  return [{ name: 'Shortest', words, time: '' }];
}

/** What came after a PLL skip: the last U turn and its time. */
function thenRow(solve: SavedSolve): DetailRow[] {
  const after = afterSkip(solve);
  if (!after) return [];
  const words = after.turn ? [{ text: after.turn, wrong: false }] : [];
  return [{ name: 'Then', words, time: after.time }];
}

/** A row for each pair, OLL step or the PLL: its last try, when it was done more than once. */
function stepRows(steps: ReviewStep[], stage: Stage): DetailRow[] {
  const tries = new Map<string, ReviewStep[]>();
  for (const step of steps) {
    if (step.stage !== stage || step.row === undefined) continue;
    tries.set(step.row, [...(tries.get(step.row) ?? []), step]);
  }
  return [...tries].map(([name, all]) => ({
    name,
    words: caseWords(all),
    // The PLL's is in the table already. A try after the step was first done has none.
    time: stage === 'pll' ? '' : ownTime(all.at(-1)!),
  }));
}

/** A skip is said in words. */
const ownTime = ({ time }: ReviewStep) => (time === 'skip' ? '' : time);

function caseWords(tries: ReviewStep[]): DetailRow['words'] {
  const last = tries.at(-1)!;
  const marks = [...last.marks];
  const earlier = tries.slice(0, -1).flatMap((step) => step.marks);
  if (earlier.some((mark) => mark === NOT_FINISHED)) {
    marks.push({ text: 'mistake', wrong: true });
  }
  const text = last.caseName ?? (last.marks.length === 0 ? last.verdict : undefined);
  const name = text ? [{ text, wrong: marks.some((mark) => mark.wrong) }] : [];
  return [...name, ...marks].map((word, i) =>
    i === 0 ? word : { ...word, text: uncapitalize(word.text) },
  );
}

/** Reading the pairs of thousands of solves takes a moment: once for each list. */
const meansOf = new WeakMap<readonly SavedSolve[], Map<number | undefined, DetailBlock[]>>();

/**
 * The blocks of a row of means, over the newest `n` solves or all: the turns of each main step,
 * the times of the pairs and OLL steps, and how many skips are left out.
 */
export function meanDetails(solves: readonly SavedSolve[], n?: number): DetailBlock[] {
  const known = meansOf.get(solves) ?? new Map<number | undefined, DetailBlock[]>();
  meansOf.set(solves, known);
  const blocks = known.get(n) ?? workOutMeans(solves.slice(0, n));
  known.set(n, blocks);
  return blocks;
}

function workOutMeans(solves: readonly SavedSolve[]): DetailBlock[] {
  const moves = moveMeans(solves);
  const skips = skipCounts(solves);
  // A DNF counts nowhere, so its pairs aren't needed.
  const withSub = solves
    .filter((solve) => !solve.penalty.dnf)
    .map((solve) => ({ ...solve, sub: subSplitsOf(solve) }));
  const times = subSplitMeans(withSub);
  return STAGES.map((stage) => ({
    name: STAGE_NAMES[stage],
    turns: moves[stage] === null ? '—' : `${moves[stage].toFixed(1)} turns`,
    rows: [
      ...SUB_STAGES_OF[stage].map((part) => ({
        name: PART_NAMES[part],
        words: [],
        time: times[part] === null ? '—' : formatTime(times[part]),
      })),
      ...(skips[stage] > 0
        ? [{ name: 'Skips left out', words: [], time: String(skips[stage]) }]
        : []),
    ],
  }));
}
