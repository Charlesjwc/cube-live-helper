import { ALGORITHMS, caseState, F2L_GROUP_LABELS, type Algorithm } from '../core/algorithms';
import { preAuf } from '../core/cases';
import { CROSS_HOLD, crossText } from '../core/cross';
import { parseFaceTurn, type CubeState, type FaceTurn } from '../core/cube';
import { PAIR_NAMES, pairFrame, type CaseStatus } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { COLOR_NAMES, LL_FRAMES, U_TEXT, parseAlg, withUFirst, type Frame } from '../core/moves';
import { STAGES, type Stage } from '../core/stages';
import {
  stageTime,
  statesAfter,
  subStageTime,
  type StageSplit,
  type SubStage,
} from '../core/timing';
import type { SavedLook, SavedSolve } from '../data/solve';
import { stuckWhere } from './f2lText';
import {
  NOT_KNOWN,
  STAGE_NAMES,
  SUB_STAGES_OF,
  crossReviewOf,
  endMissed,
  f2lReviews,
  inWithCross,
  lookResult,
  moveText,
  movesText,
  ownTimeText,
  plural,
  savedStartAndTurns,
  standardText,
  subSplitsOf,
  tookNoTurns,
  yourCrossMoves,
  yourMoves,
  yourPairMoves,
} from './solveText';

/**
 * What the solve page shows: the steps of a saved solve with their times and marks, and for each
 * the case, the picture, the algorithms and one line that says what they mean. The page only draws
 * it (docs/CUBE_LOGIC.md section 8 for the pairs).
 */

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
  /** Short words in the list, such as "4 extra moves"; `wrong` ones are marked. */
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

/** What is missing from a solve and why; null when everything is there. */
export function missingText(solve: SavedSolve): string | null {
  if (!solve.splits) return 'No cube: total time only';
  if (solve.resynced) {
    return 'Resynced: splits may be off. A turn was missed, so the pairs and your moves are not shown.';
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

// ---- the main steps --------------------------------------------------------------------------

export const NOT_FINISHED = { text: 'Not finished', wrong: true };

/** A main step with nothing but its name and time. */
function mainStep(solve: SavedSolve, stage: Stage): ReviewStep {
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
    time: ownTimeText(stageTime(solve.splits!, stage), split),
    marks: stopped ? [NOT_FINISHED] : [],
    title: STAGE_NAMES[stage],
    about: '',
    lines: [],
    verdict: missed ? NOT_KNOWN : stopped ? 'Not finished' : split ? '' : 'Not reached',
  };
}

const isSkip = (own: number | null, split: StageSplit) => own === 0 && split.moves === 0;

/** F2L or OLL: its time, its moves and its parts. */
function stageStep(solve: SavedSolve, stage: 'f2l' | 'oll', parts: ReviewStep[]): ReviewStep {
  const step = mainStep(solve, stage);
  const split = solve.splits![stage];
  if (split === null) {
    // An OLL step that wasn't finished has its own mark.
    const marked = parts.some((part) => part.marks.includes(NOT_FINISHED));
    return marked ? { ...step, marks: [] } : step;
  }
  if (isSkip(stageTime(solve.splits!, stage), split)) return { ...step, verdict: 'Skipped' };
  const sub = subSplitsOf(solve);
  return {
    ...step,
    about: `${step.time}, ${movesText(split.moves)}`,
    parts: SUB_STAGES_OF[stage].flatMap((part) => {
      const partSplit = sub?.[part];
      if (!partSplit) return [];
      const name = PART_NAMES[part];
      const time = ownTimeText(subStageTime(solve.splits!, sub, part), partSplit);
      return [{ name, time, moves: movesText(partSplit.moves) }];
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

function crossStep(solve: SavedSolve): ReviewStep {
  const step = mainStep(solve, 'cross');
  const review = crossReviewOf(solve);
  const saved = savedStartAndTurns(solve);
  const split = solve.splits!.cross;
  if (split && isSkip(split.at, split)) return { ...step, verdict: 'Skipped' };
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
        label: `Shortest, ${movesText(review.shortest.length)}`,
        moves: crossText(review.shortest).split(' '),
      },
      { label: `Yours, ${movesText(yours.length)}`, moves: yours },
    ],
    verdict: extra > 0 ? plural(extra, 'extra move') : 'As short as possible',
  };
}

const extraMark = (extra: number) =>
  extra > 0 ? [{ text: plural(extra, 'extra move'), wrong: true }] : [];

// ---- the pairs -------------------------------------------------------------------------------

const caseName = ({ f2lCase }: CaseStatus) => `Case ${f2lCase.number}`;
const caseAbout = (status: CaseStatus) => {
  const group = F2L_GROUP_LABELS[status.f2lCase.group];
  return `${caseName(status)}, ${group.charAt(0).toLowerCase()}${group.slice(1)}`;
};

/** "Pair 1, green-red": the pair that went in as number `index`. */
export const pairName = (index: number, review: PairReview): string =>
  `${PART_NAMES[SUB_STAGES_OF.f2l[index]]}, ${PAIR_NAMES[review.pair]}`;

function pairSteps(solve: SavedSolve): ReviewStep[] {
  const reviews = f2lReviews(solve);
  const saved = savedStartAndTurns(solve);
  if (!reviews || !saved) return [];
  const states = statesAfter(saved.start, saved.turns);
  const sub = subSplitsOf(solve);
  return reviews.map((review, i) => {
    const part = SUB_STAGES_OF.f2l[i];
    const state = review.fromTurn === 0 ? saved.start : states[review.fromTurn - 1];
    const name = pairName(i, review);
    const step: ReviewStep = {
      name,
      stage: 'f2l',
      row: PART_NAMES[part],
      main: false,
      time: sub ? ownTimeText(subStageTime(solve.splits!, sub, part), sub[part]) : '',
      marks: [],
      title: name,
      about: '',
      picture: {
        state,
        frame: pairFrame(review.pair),
        pairs: [...review.solvedBefore, review.pair],
      },
      lines: [],
      verdict: '',
    };
    if (tookNoTurns(review)) {
      const withCross = inWithCross(reviews, i);
      return {
        ...step,
        caseName: 'Skipped',
        verdict: withCross
          ? 'Already in when the cross was done'
          : 'Went in together with the pair before',
      };
    }
    return { ...step, ...pairDetails(solve, review, step.picture!) };
  });
}

/** What is said about a pair you put in with turns of its own. */
function pairDetails(
  solve: SavedSolve,
  review: PairReview,
  picture: ReviewPicture,
): Partial<ReviewStep> {
  const { status, takeOut, standardMoves, shorter, hadChoice, joined } = review;
  const moves = yourPairMoves(solve, review);
  // A joined move is not in the splits' count, but it counts when comparing with the standard.
  const count = joined
    ? `${movesText(moves.length - 1)}, plus 1 joined to the pair before`
    : movesText(moves.length);
  const yours = { label: `Yours, ${count}`, moves };
  if (status.kind === 'solved') return { lines: [yours], verdict: 'Went in earlier' };

  const extra = moves.length - standardMoves!;
  const compared: Partial<ReviewStep> = {
    marks: extraMark(extra),
    verdict: pairVerdict(extra, review.standard),
    extra: shorter
      ? {
          label:
            `A shorter pair to insert: ${PAIR_NAMES[shorter.status.pair]}, ` +
            `case ${shorter.status.f2lCase.number}, ${movesText(shorter.moves)}, ` +
            inFront(shorter.status.frame),
          moves: standardText(shorter.status).split(' '),
        }
      : undefined,
    note: !shorter && hadChoice ? 'The shortest pair to insert here' : undefined,
  };
  if (status.kind === 'case') {
    const standard = {
      label: `Standard, ${movesText(standardMoves!)}`,
      moves: standardText(status).split(' '),
    };
    return {
      ...compared,
      caseName: caseName(status),
      about: caseAbout(status),
      lines: [standard, yours],
    };
  }

  const { inserts, status: then } = takeOut!;
  const pieces = inserts.length === 1 ? ['it'] : ['the first piece', 'the second piece'];
  return {
    ...compared,
    marks: [{ text: 'Stuck', wrong: false }, ...compared.marks!],
    about: `Was stuck: ${stuckWhere(status, 'past')}`,
    // The cube before the first insert, held as for that insert.
    picture: { ...picture, frame: inserts[0].frame },
    lines: [
      ...inserts.map((insert, i) => ({
        label: `Standard: take ${pieces[i]} out, ${movesText(insert.moves)}, ${inFront(insert.frame)}`,
        moves: withUFirst(insert.pre, insert.alg).split(' '),
      })),
      {
        label: `Standard: then case ${then.f2lCase.number}, ${movesText(then.turns)}, ${inFront(then.frame)}`,
        moves: standardText(then).split(' '),
      },
      { ...yours, label: `${yours.label}, ${inFront(pairFrame(review.pair))}` },
    ],
  };
}

function pairVerdict(extra: number, standard: boolean): string {
  if (extra > 0) return `Your way takes ${plural(extra, 'extra move')}`;
  // Done as the standard can be one move lower, when a U turn and the d after it cancel out.
  if (standard) return 'Same as the standard';
  return extra === 0 ? 'As short as the standard' : 'Shorter than the standard';
}

// ---- the last layer --------------------------------------------------------------------------

export const LOOK_NAMES: Record<SavedLook['step'], { row: string; title: string }> = {
  'oll-edges': { row: 'Edges', title: 'OLL edges' },
  'oll-corners': { row: 'Corners', title: 'OLL corners' },
  pll: { row: 'PLL', title: 'PLL' },
};

/** The looks of these steps, with their index in the solve's list. */
const looksOf = (solve: SavedSolve, steps: SavedLook['step'][]) =>
  (solve.lastLayer ?? []).filter((look) => steps.includes(look.step));

function ollSteps(solve: SavedSolve): ReviewStep[] {
  const sub = subSplitsOf(solve);
  const looks = looksOf(solve, ['oll-edges', 'oll-corners']);
  /** The look that finished a part: it ended on the turn of the split. */
  const finisher = (step: SavedLook['step'], split: StageSplit | null | undefined) =>
    looks.find(
      (look) =>
        look.step === step &&
        look.endTurn !== null &&
        split != null &&
        solve.turns[look.endTurn]?.at === split.at,
    );
  const own = { 'oll-edges': 'ollEdges', 'oll-corners': 'ollCorners' } as const;
  const timeOf = (part: SubStage) =>
    sub ? ownTimeText(subStageTime(solve.splits!, sub, part), sub[part]) : '';

  const rows = looks.map((look) => {
    const part = own[look.step as keyof typeof own];
    const finished = finisher(look.step, sub?.[part]) === look;
    return lookStep(solve, look, finished ? timeOf(part) : '');
  });
  // A part without a look of its own: skipped, or its case isn't saved.
  const rest = (step: keyof typeof own): ReviewStep[] => {
    const split = sub?.[own[step]];
    if (!split || finisher(step, split)) return [];
    const skipped = isSkip(subStageTime(solve.splits!, sub!, own[step]), split);
    return [
      {
        name: LOOK_NAMES[step].row,
        stage: 'oll',
        row: LOOK_NAMES[step].row,
        caseName: skipped ? 'Skipped' : 'Not known',
        main: false,
        time: timeOf(own[step]),
        marks: [],
        title: LOOK_NAMES[step].title,
        about: '',
        lines: [],
        verdict: skipped ? 'Skipped' : noCaseText(solve),
      },
    ];
  };
  return [...rest('oll-edges'), ...rows, ...rest('oll-corners')];
}

/** The marks and the words of a main step that has no end. */
const notFinished = ({ marks, verdict }: ReviewStep) => ({ marks, verdict });

function pllSteps(solve: SavedSolve): ReviewStep[] {
  const step: ReviewStep = { ...mainStep(solve, 'pll'), row: 'Case' };
  const split = solve.splits!.pll;
  const looks = looksOf(solve, ['pll']);
  const ended = looks.filter((look) => !lookResult(solve, look).notFinished);
  const finisher = split ? ended.at(-1) : undefined;
  const rows = looks.map((look) => ({
    ...lookStep(solve, look, look === finisher ? step.time : ''),
    main: true,
  }));
  if (finisher) return rows;
  if (!split) {
    // The case was done but not the cube, such as without the last U turn: that isn't finished.
    const last = rows.at(-1);
    if (last && looks.at(-1)!.endTurn !== null) Object.assign(last, notFinished(step));
    return last ? rows : [step];
  }
  const verdict = pllWithoutLook(solve, split);
  const caseName = verdict === noCaseText(solve) ? 'Not known' : verdict;
  return [...rows, { ...step, caseName, verdict }];
}

/** A PLL with no case of its own: skipped, perhaps with a last U turn, or not saved. */
function pllWithoutLook(solve: SavedSolve, split: StageSplit): string {
  if (isSkip(stageTime(solve.splits!, 'pll'), split)) return 'Skipped';
  const { oll } = solve.splits!;
  const after = solve.turns.filter((t) => oll && t.at > oll.at).map((t) => parseFaceTurn(t.turn));
  // Your U is our D.
  if (split.moves === 1 && after.length > 0 && after.every((t) => t?.face === 'D')) {
    const amount = after.reduce((sum, t) => sum + t!.amount, 0);
    return `Skipped, last turn ${U_TEXT[amount % 4]}`;
  }
  return noCaseText(solve);
}

const noCaseText = (solve: SavedSolve) =>
  solve.lastLayer
    ? 'The case is not known'
    : 'The case is not known: this solve is from before the app saved them';

/** One try at a last-layer step. */
function lookStep(solve: SavedSolve, look: SavedLook, time: string): ReviewStep {
  const { row, title } = LOOK_NAMES[look.step];
  const algorithm = ALGORITHMS.find((a) => a.step === look.step && a.name === look.name);
  const { verdict, wrongTurns, notFinished } = lookResult(solve, look);
  const step: ReviewStep = {
    name: row,
    stage: look.step === 'pll' ? 'pll' : 'oll',
    row: look.step === 'pll' ? 'Case' : row,
    caseName: algorithm?.label ?? look.name,
    main: false,
    time,
    marks: notFinished
      ? [NOT_FINISHED]
      : wrongTurns > 0
        ? [{ text: plural(wrongTurns, 'wrong turn'), wrong: true }]
        : [],
    title,
    about: algorithm?.label ?? look.name,
    lines: [],
    verdict,
  };
  if (!algorithm) return step;

  const { state, frame, pre } = lookStart(solve, look, algorithm);
  const standard = withUFirst(pre, algorithm.alg).split(' ');
  step.picture = { state, frame };
  step.lines = [{ label: `Standard, ${movesText(algMoves(standard))}`, moves: standard }];
  const yours = yourLookMoves(solve, look);
  if (yours) {
    step.lines.push({
      label: `Yours, ${movesText(yours.count)}`,
      moves: yours.moves,
    });
    if (!yours.asStandard) {
      step.note = 'Slices and wide turns are written as the faces that turned.';
    }
  }
  return step;
}

/** The moves of a written algorithm: turning the whole cube is not one. */
const algMoves = (moves: string[]) => moves.filter((move) => !/^[xyz]/.test(move)).length;

/** The cube when the case was recognized, how you held it, and the U turn that comes first. */
function lookStart(solve: SavedSolve, look: SavedLook, algorithm: Algorithm) {
  const front = LL_FRAMES.find((frame) => COLOR_NAMES[frame.F] === look.front);
  const saved = savedStartAndTurns(solve);
  if (saved) {
    const state = statesAfter(saved.start, saved.turns)[look.startTurn] ?? saved.start;
    const known = front && preAuf(state, algorithm, front);
    if (front && known != null) return { state, frame: front, pre: known };
    // As in the helper: the first hold that needs no U turn.
    const frame = LL_FRAMES.find((f) => preAuf(state, algorithm, f) === 0);
    if (frame) return { state, frame, pre: 0 };
  }
  // Without the turns: the case itself.
  const frame = front ?? LL_FRAMES[0];
  return { state: caseState(algorithm, frame), frame, pre: 0 };
}

/** How far the turns go in all, in quarter turns. */
const quarters = (turns: FaceTurn[]) =>
  turns.reduce((sum, turn) => sum + Math.min(turn.amount, 4 - turn.amount), 0);

/** Your moves in a look: turns `from` to `to` of the solve. */
interface YourLook {
  moves: string[];
  /** How many moves they are: turning the whole cube is not one. */
  count: number;
  asStandard: boolean;
  from: number;
  to: number;
  frame: Frame;
}

/**
 * Your moves in a look, in its hold; null when the turns are not known. The cube reports wide and
 * slice turns as other faces, so a look that was followed without a wrong turn is written as the
 * algorithm itself (`asStandard`), after your own first U turn.
 */
export function yourLookMoves(solve: SavedSolve, look: SavedLook): YourLook | null {
  const saved = savedStartAndTurns(solve);
  const algorithm = ALGORITHMS.find((a) => a.step === look.step && a.name === look.name);
  if (!saved || !algorithm) return null;
  const from = look.startTurn + 1;
  const { frame } = lookStart(solve, look, algorithm);
  if (look.endTurn !== null && look.followed && look.wrongTurns === 0) {
    const turns = saved.turns.slice(from, look.endTurn + 1);
    const start = turns.findIndex((turn) => turn.face !== 'D');
    const first = turns.slice(0, start).reduce((sum, turn) => sum + turn.amount, 0);
    const shown = parseAlg(algorithm.alg, LL_FRAMES[0]).steps.flatMap((s) => s.turns);
    // More turning than that: you went back and forth on the way, so it isn't just the algorithm.
    if (quarters(turns.slice(start)) === quarters(shown)) {
      const moves = withUFirst(first % 4, algorithm.alg).split(' ');
      // U turns that cancel out are a move too, as everywhere.
      if (start > 0 && first % 4 === 0) moves.unshift(moveText(turns.slice(0, start), frame));
      return { moves, count: algMoves(moves), asStandard: true, from, to: look.endTurn, frame };
    }
  }
  // A look that was never finished ends where the next one starts, or with the solve.
  const looks = solve.lastLayer ?? [];
  const next = looks.find((other) => other.startTurn > look.startTurn);
  const to = look.endTurn ?? next?.startTurn ?? saved.turns.length - 1;
  const moves = yourMoves(solve, from, to, frame);
  return { moves, count: moves.length, asStandard: false, from, to, frame };
}
