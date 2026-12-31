import { CROSS_HOLD, crossText } from '../core/cross';
import type { CubeState } from '../core/cube';
import { COLOR_NAMES, type Frame } from '../core/moves';
import { STAGES, type Stage } from '../core/stages';
import { isSkip, stageTime, subStageTime, type SubStage } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import {
  NOT_KNOWN,
  crossReviewOf,
  endMissed,
  savedStartAndTurns,
  subSplitsOf,
  yourCrossMoves,
} from './solveFacts';
import { STAGE_NAMES, SUB_STAGES_OF, ownTimeText } from './solveText';
import { plural, turnsText } from './words';

/** The main steps on the solve page, and what every step there is made of. */

/** An algorithm with the words above it. */
export interface ReviewLine {
  label: string;
  moves: string[];
}

export interface ReviewPicture {
  state: CubeState;
  /** How you hold it. */
  frame: Frame;
  /** For F2L: the pairs in color; the other pieces are grey. */
  pairs?: number[];
}

export interface ReviewStep {
  /** Its name in the list. */
  name: string;
  /** The main step it belongs to. */
  stage: Stage;
  /** For the pairs and the last layer, its name in History: "Pair 1", "Edges" or "Case". */
  row?: string;
  /** Its case in a word or two, such as "Case 5"; none when the marks or the verdict say it all. */
  caseName?: string;
  /** One of the four main steps, not a pair or an OLL step. */
  main: boolean;
  /** Its own time; empty when it has none. */
  time: string;
  /** Short words in the list, such as "4 extra turns"; `wrong` ones are marked. */
  marks: { text: string; wrong: boolean }[];
  /** Above the algorithms: the step, and its case. */
  title: string;
  about: string;
  picture?: ReviewPicture;
  lines: ReviewLine[];
  /** What the lines mean. */
  verdict: string;
  /** Under it: the pair that was shorter to insert, or how the moves are written. */
  extra?: ReviewLine;
  note?: string;
  /** For F2L and OLL: a short list of their parts. */
  parts?: { name: string; time: string; moves: string }[];
}

export const inFront = (frame: Frame) => `${COLOR_NAMES[frame.F]} in front`;

export const NOT_FINISHED = { text: 'Not finished', wrong: true };

/** A main step with nothing but its name and time. */
export function mainStep(solve: SavedSolve, stage: Stage): ReviewStep {
  const split = solve.splits![stage];
  const before = STAGES[STAGES.indexOf(stage) - 1];
  // Where you stopped; the steps after it only have a dash.
  const missed = split === null && endMissed(solve, stage);
  const stopped =
    split === null && !missed && (stage === 'cross' || solve.splits![before] !== null);
  return {
    name: STAGE_NAMES[stage],
    stage,
    main: true,
    time: ownTimeText(stage, stageTime(solve.splits!, stage), split, solve.resynced),
    marks: stopped ? [NOT_FINISHED] : [],
    title: STAGE_NAMES[stage],
    about: '',
    lines: [],
    verdict: missed ? NOT_KNOWN : stopped ? 'Not finished' : split ? '' : 'Not reached',
  };
}

/** F2L or OLL: its time, its moves and its parts. */
export function stageStep(
  solve: SavedSolve,
  stage: 'f2l' | 'oll',
  parts: ReviewStep[],
): ReviewStep {
  const step = mainStep(solve, stage);
  const split = solve.splits![stage];
  if (split === null) {
    // An OLL step that wasn't finished has its own mark.
    const marked = parts.some((part) => part.marks.includes(NOT_FINISHED));
    return marked ? { ...step, marks: [] } : step;
  }
  if (isSkip(stage, stageTime(solve.splits!, stage), split, solve.resynced)) {
    return { ...step, verdict: 'Skipped' };
  }
  const sub = subSplitsOf(solve); // none after a resync
  return {
    ...step,
    about: `${step.time}, ${turnsText(split.moves)}`,
    parts: SUB_STAGES_OF[stage].flatMap((part) => {
      const partSplit = sub?.[part];
      if (!partSplit) return [];
      const name = PART_NAMES[part];
      const time = ownTimeText(part, subStageTime(solve.splits!, sub, part), partSplit, false);
      return [{ name, time, moves: turnsText(partSplit.moves) }];
    }),
  };
}

export const PART_NAMES: Record<SubStage, string> = {
  pair1: 'Pair 1',
  pair2: 'Pair 2',
  pair3: 'Pair 3',
  pair4: 'Pair 4',
  ollEdges: 'Edges',
  ollCorners: 'Corners',
};

export function crossStep(solve: SavedSolve): ReviewStep {
  const step = mainStep(solve, 'cross');
  const review = crossReviewOf(solve);
  const saved = savedStartAndTurns(solve);
  const split = solve.splits!.cross;
  if (split && isSkip('cross', split.at, split, solve.resynced))
    return { ...step, verdict: 'Skipped' };
  if (!review || !saved) return step;
  const yours = yourCrossMoves(solve);
  const extra = yours.length - review.shortest.length;
  return {
    ...step,
    about: 'Shortest white cross',
    marks: extraMark(extra),
    picture: { state: saved.start, frame: CROSS_HOLD },
    lines: [
      {
        label: `Shortest, ${turnsText(review.shortest.length)}`,
        moves: crossText(review.shortest).split(' '),
      },
      { label: `Yours, ${turnsText(yours.length)}`, moves: yours },
    ],
    verdict: extra > 0 ? plural(extra, 'extra turn') : 'As short as possible',
  };
}

export const extraMark = (extra: number) =>
  extra > 0 ? [{ text: plural(extra, 'extra turn'), wrong: true }] : [];
