import { CROSS_HOLD, crossText } from '../core/cross';
import type { CubeState } from '../core/cube';
import { COLOR_NAMES, type Frame } from '../core/moves';
import type { Stage } from '../core/stages';
import type { SubStage } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { NOT_KNOWN, endMissed, yourMoves } from './solveFacts';
import { STAGE_NAMES, partTimeText } from './solveText';
import { crossOf, tryTitle, type StepTry } from './solveTries';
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

export const MISTAKE = { text: 'Mistake', wrong: true };

/** "F2L broke and had to be redone" */
export const redoneText = (t: StepTry) => `${t.redone} broke and had to be redone`;

/** A main step with nothing but its name and time, and how it ended. */
export function mainStep(solve: SavedSolve, t: StepTry): ReviewStep {
  const { stage, split, time } = t;
  const missed = split === null && endMissed(solve, stage);
  // Where you stopped; the steps after it only have a dash.
  const stopped = t.stopped && !missed;
  const step: ReviewStep = {
    name: STAGE_NAMES[stage],
    stage,
    main: true,
    time,
    marks: stopped ? [NOT_FINISHED] : [],
    title: tryTitle(t),
    about: '',
    lines: [],
    verdict: missed ? NOT_KNOWN : stopped ? 'Not finished' : split ? '' : 'Not reached',
  };
  return t.mistake ? { ...step, marks: [MISTAKE], verdict: redoneText(t) } : step;
}

/** F2L or OLL: its time, its moves and its parts. */
export function stageStep(solve: SavedSolve, t: StepTry, parts: ReviewStep[]): ReviewStep {
  const step = mainStep(solve, t);
  if (t.split === null) {
    // An OLL step that wasn't finished has its own mark.
    const marked = parts.some((part) => part.marks.includes(NOT_FINISHED));
    return marked ? { ...step, marks: [] } : step;
  }
  if (t.time === 'skip') return { ...step, verdict: 'Skipped' };
  return {
    ...step,
    about: `${step.time}, ${turnsText(t.split.moves)}`,
    parts: t.parts
      .filter((part) => part.end !== null)
      .map((part) => ({
        name: PART_NAMES[part.part] + (part.failed ? ', mistake' : ''),
        time: partTimeText(part),
        moves: turnsText(part.moves),
      })),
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

export function crossStep(solve: SavedSolve, t: StepTry): ReviewStep {
  const step = mainStep(solve, t);
  if (t.time === 'skip') return { ...step, verdict: 'Skipped' };
  const cross = crossOf(solve, t);
  if (!cross) return step;
  const { shortest, state, from, to } = cross;
  const yours = yourMoves(solve, from, to, CROSS_HOLD);
  const extra = yours.length - shortest.length;
  return {
    ...step,
    about: 'Shortest white cross',
    marks: extraMark(extra),
    picture: { state, frame: CROSS_HOLD },
    lines: [
      { label: `Shortest, ${turnsText(shortest.length)}`, moves: crossText(shortest).split(' ') },
      { label: `Yours, ${turnsText(yours.length)}`, moves: yours },
    ],
    verdict: extra > 0 ? plural(extra, 'extra turn') : 'As short as possible',
  };
}

export const extraMark = (extra: number) =>
  extra > 0 ? [{ text: plural(extra, 'extra turn'), wrong: true }] : [];
