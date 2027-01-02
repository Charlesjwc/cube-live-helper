import { SUB_STAGES_OF } from '../core/timing';
import { moveMeans, skipCounts, subSplitMeans } from '../core/stats';
import { STAGES } from '../core/stages';
import { formatTime } from '../core/timer';
import type { SavedSolve } from '../data/solve';
import { PART_NAMES, type ReviewStep } from './reviewMain';
import { stepsOfTry } from './solveReview';
import { STAGE_NAMES } from './solveText';
import { subSplitsOf } from './solveFacts';
import { crossOf, stepTries, type StepTry } from './solveTries';
import { afterSkip } from './reviewLastLayer';
import { turnsText, uncapitalize } from './words';

/** What a row of the History page shows when you open it: a block for each try at a main step. */

export interface DetailBlock {
  name: string;
  /** The try was a mistake. */
  wrong: boolean;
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

/** The blocks of a solve, one for each try; none when it was timed without a cube. */
export function solveDetails(solve: SavedSolve): DetailBlock[] {
  const tries = stepTries(solve);
  // Without a mistake the times of the main steps are in the table already.
  const withTimes = tries.some((t) => t.mistake);
  return tries.map((t) => ({
    name: STAGE_NAMES[t.stage] + (t.mistake ? ', mistake' : ''),
    wrong: t.mistake,
    turns: t.split ? turnsText(t.split.moves) : '—',
    rows:
      t.stage === 'cross'
        ? crossRows(solve, t, withTimes)
        : [...stepRows(stepsOfTry(solve, t), withTimes), ...thenRow(solve, t)],
  }));
}

function crossRows(solve: SavedSolve, t: StepTry, withTime: boolean): DetailRow[] {
  const cross = crossOf(solve, t);
  if (!cross) return [];
  const words = [{ text: turnsText(cross.shortest.length), wrong: false }];
  const time = withTime ? [{ name: 'Time', words: [], time: t.time }] : [];
  return [...time, { name: 'Shortest', words, time: '' }];
}

/** What came after a PLL skip: the last U turn and its time. */
function thenRow(solve: SavedSolve, t: StepTry): DetailRow[] {
  const after = afterSkip(solve, t);
  if (!after) return [];
  const words = after.turn ? [{ text: after.turn, wrong: false }] : [];
  return [{ name: 'Then', words, time: after.time }];
}

/** A row for each pair, OLL step or the PLL, with every case it had. */
function stepRows(steps: ReviewStep[], withTimes: boolean): DetailRow[] {
  const rows = new Map<string, ReviewStep[]>();
  for (const step of steps) {
    if (step.row === undefined) continue;
    rows.set(step.row, [...(rows.get(step.row) ?? []), step]);
  }
  const [main] = steps;
  return [...rows].map(([name, cases]) => {
    const pll = main.stage === 'pll';
    const timed = pll ? withTimes && main : cases.find((step) => step.time !== '');
    return { name, words: caseWords(cases), time: timed ? ownTime(timed) : '' };
  });
}

/** A skip is said in words. */
const ownTime = ({ time }: ReviewStep) => (time === 'skip' ? '' : time);

/** "T, then Ua" when one case turned into another, and the marks of the last one. */
function caseWords(cases: ReviewStep[]): DetailRow['words'] {
  const last = cases.at(-1)!;
  const text = last.caseName ?? (last.marks.length === 0 ? last.verdict : undefined);
  const names = [...cases.slice(0, -1).map((step) => step.caseName), text].filter(Boolean);
  const wrong = last.marks.some((mark) => mark.wrong);
  const name = names.length > 0 ? [{ text: names.join(', then '), wrong }] : [];
  return [...name, ...last.marks].map((word, i) =>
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
    wrong: false,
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
