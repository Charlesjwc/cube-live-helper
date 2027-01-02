import { caseState, findAlgorithm, type Algorithm } from '../core/algorithms';
import { preAuf } from '../core/cases';
import type { FaceTurn } from '../core/cube';
import { COLOR_NAMES, LL_FRAMES, parseAlg, withUFirst, type Frame } from '../core/moves';
import { formatTime } from '../core/timer';
import { statesAfter } from '../core/timing';
import type { SavedLook, SavedSolve } from '../data/solve';
import { lookResult, moveText, savedStartAndTurns, uTurnsText, yourMoves } from './solveFacts';
import { partTimeText } from './solveText';
import { failedLook, nthCase, turnedInto, type StepTry, type TryLook } from './solveTries';
import { capitalize, plural, turnsText } from './words';
import { MISTAKE, NOT_FINISHED, mainStep, redoneText, type ReviewStep } from './reviewMain';

/** The OLL steps and PLL on the solve page. */

export const LOOK_NAMES: Record<SavedLook['step'], { row: string; title: string }> = {
  'oll-edges': { row: 'Edges', title: 'OLL edges' },
  'oll-corners': { row: 'Corners', title: 'OLL corners' },
  pll: { row: 'PLL', title: 'PLL' },
};

const PART_OF = { 'oll-edges': 'ollEdges', 'oll-corners': 'ollCorners' } as const;

/** The OLL steps of a try: a row for each look, and for a part that had none. */
export function ollSteps(solve: SavedSolve, t: StepTry): ReviewStep[] {
  const failed = failedLook(t);
  const partOf = (step: keyof typeof PART_OF) => t.parts.find((p) => p.part === PART_OF[step]);
  /** The look that finished a part, or that went wrong in it. */
  const lookOf = (step: keyof typeof PART_OF) => {
    const part = partOf(step);
    if (!part || part.end === null) return undefined;
    if (part.failed) return failed;
    return t.looks.find(
      (look) =>
        look.step === step && look.endTurn !== null && solve.turns[look.endTurn]?.at === part.end,
    );
  };

  const rows = t.looks.map((look) => {
    const step = (['oll-edges', 'oll-corners'] as const).find((s) => lookOf(s) === look);
    const time = step ? partTimeText(partOf(step)!) : '';
    return look === failed ? failedStep(solve, t, look, time) : lookStep(solve, t, look, time);
  });
  // A part without a look of its own: skipped, or its case isn't saved.
  const rest = (step: keyof typeof PART_OF): ReviewStep[] => {
    const part = partOf(step);
    if (!part || part.end === null || lookOf(step)) return [];
    const time = partTimeText(part);
    const { row, title } = LOOK_NAMES[step];
    return [
      {
        name: row,
        stage: 'oll',
        row,
        caseName: time === 'skip' ? 'Skip' : 'Not known',
        main: false,
        time,
        marks: part.failed ? [MISTAKE] : [],
        title: title + (part.failed ? ', mistake' : ''),
        about: '',
        lines: [],
        verdict: time === 'skip' ? 'Skipped' : part.failed ? redoneText(t) : noCaseText(solve),
      },
    ];
  };
  return [...rest('oll-edges'), ...rows, ...rest('oll-corners')];
}

/** The marks and the words of a main step that has no end. */
const notFinished = ({ marks, verdict }: ReviewStep) => ({ marks, verdict });

export function pllSteps(solve: SavedSolve, t: StepTry): ReviewStep[] {
  const step: ReviewStep = { ...mainStep(solve, t), row: 'Case' };
  if (t.looks.length > 1) return pllWithCases(solve, t, step);
  const { looks } = t;
  const look = looks.at(0);
  if (t.mistake) {
    const main = { ...step, ...failedCase(solve, t) };
    return [failedLook(t) ? { ...main, caseName: main.about } : main];
  }
  if (look) {
    const only = { ...lookStep(solve, t, look, step.time), main: true, title: step.title };
    // The case was done but not the cube, such as without the last U turn: that isn't finished.
    return [!t.split && look.endTurn !== null ? { ...only, ...notFinished(step) } : only];
  }
  if (!t.split) return [step];
  if (t.time !== 'skip') return [{ ...step, caseName: 'Not known', verdict: noCaseText(solve) }];
  return [{ ...step, caseName: 'Skip', verdict: skipText(solve, t) }];
}

/** A PLL in which one case turned into another: the main step, and under it every case. */
function pllWithCases(solve: SavedSolve, t: StepTry, step: ReviewStep): ReviewStep[] {
  const failed = failedLook(t);
  const cases = t.looks.map((look) =>
    look === failed ? failedStep(solve, t, look, '') : lookStep(solve, t, look, ''),
  );
  const main = { ...step, ...failedCase(solve, t), row: undefined };
  if (!t.mistake) {
    if (t.split) main.about = `${step.time}, ${turnsText(t.split.moves)}`;
    main.verdict = t.looks.map(caseLabel).join(', then ');
  }
  const last = cases.at(-1)!;
  // As in the PLL with one case: the last one was done, but not the cube.
  if (!t.split && t.looks.at(-1)!.endTurn !== null) Object.assign(last, notFinished(step));
  // The case that wasn't finished has the mark.
  if (last.marks.includes(NOT_FINISHED)) main.marks = [];
  return [main, ...cases];
}

/** "Skipped, then U, 0.45", or only "Skipped" when nothing came after it. */
function skipText(solve: SavedSolve, t: StepTry): string {
  const after = afterSkip(solve, t);
  if (!after) return 'Skipped';
  return after.turn ? `Skipped, then ${after.turn}, ${after.time}` : `Skipped, ${after.time}`;
}

/**
 * What came after a PLL skip: the last U turn (empty when there was none) and the time. Null when
 * the PLL wasn't skipped, or nothing came after it.
 */
export function afterSkip(solve: SavedSolve, t: StepTry): { turn: string; time: string } | null {
  if (t.stage !== 'pll' || t.time !== 'skip' || (t.own === 0 && t.split!.moves === 0)) return null;
  const turns = t.range ? savedStartAndTurns(solve)!.turns : [];
  const turn = t.range ? uTurnsText(turns.slice(t.range.from, t.range.to + 1)) : '';
  return { turn, time: formatTime(t.own!) };
}

const noCaseText = (solve: SavedSolve) =>
  solve.lastLayer
    ? 'The case is not known'
    : 'The case is not known: this solve is from before the app saved them';

export const caseLabel = (look: SavedLook) =>
  findAlgorithm(look.step, look.name)?.label ?? look.name;

/** One look: a case and what you did. */
function lookStep(solve: SavedSolve, t: StepTry, look: TryLook, time: string): ReviewStep {
  const { row, title } = t.stage === 'pll' ? LOOK_NAMES.pll : LOOK_NAMES[look.step];
  const nth = nthCase(t, look);
  const next = turnedInto(t, look);
  const algorithm = findAlgorithm(look.step, look.name);
  const result = lookResult(solve, look);
  const { wrongTurns, notFinished } = result;
  const step: ReviewStep = {
    name: !nth ? row : t.stage === 'pll' ? capitalize(nth) : `${row}, ${nth}`,
    stage: t.stage,
    row: t.stage === 'pll' ? 'Case' : row,
    caseName: caseLabel(look),
    main: false,
    time,
    marks: notFinished
      ? next
        ? []
        : [NOT_FINISHED]
      : wrongTurns > 0
        ? [{ text: plural(wrongTurns, 'wrong turn'), wrong: true }]
        : [],
    title: nth ? `${title}, ${nth}` : title,
    about: caseLabel(look),
    lines: [],
    verdict: notFinished && next ? `Then the case was ${caseLabel(next)}` : result.verdict,
  };
  if (!algorithm) return step;

  const { state, frame, pre } = lookStart(solve, look, algorithm);
  const standard = withUFirst(pre, algorithm.alg).split(' ');
  step.picture = { state, frame };
  step.lines = [{ label: `Standard, ${turnsText(algMoves(standard))}`, moves: standard }];
  const yours = yourLookMoves(solve, look);
  if (yours) {
    step.lines.push({
      label: `Yours, ${turnsText(yours.count)}`,
      moves: yours.moves,
    });
    if (!yours.asStandard) {
      step.note = 'Slices and wide turns are written as the faces that turned.';
    }
  }
  return step;
}

/** The look that went wrong in a try: how far you got, and what you had to do again. */
function failedStep(solve: SavedSolve, t: StepTry, look: TryLook, time: string): ReviewStep {
  const step = lookStep(solve, t, look, time);
  const failed = { title: `${step.title}, mistake`, verdict: redoneText(t), marks: [MISTAKE] };
  const yours = yourLookMoves(solve, look);
  if (!yours) return { ...step, ...failed };
  // As written above it: a wrong turn of the same side as the one before is one turn with it.
  const right = yours.moves.at(-2);
  const where = right ? `Wrong turn after ${right}` : 'The first turn was wrong';
  return {
    ...step,
    ...failed,
    lines: [
      step.lines[0],
      { label: `Yours, stopped after ${turnsText(yours.count)}`, moves: yours.moves },
    ],
    verdict: `${where}. ${failed.verdict}`,
  };
}

/** What the main step shows after a mistake: that case. Null when there is no such case. */
export function failedCase(solve: SavedSolve, t: StepTry): Partial<ReviewStep> | null {
  const failed = failedLook(t);
  if (!failed) return null;
  const { about, picture, lines, verdict, note } = failedStep(solve, t, failed, '');
  return { about, picture, lines, verdict, note, parts: undefined };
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
export function yourLookMoves(solve: SavedSolve, look: TryLook): YourLook | null {
  const saved = savedStartAndTurns(solve);
  const algorithm = findAlgorithm(look.step, look.name);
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
  const to = look.lastTurn;
  const moves = yourMoves(solve, from, to, frame);
  return { moves, count: moves.length, asStandard: false, from, to, frame };
}
