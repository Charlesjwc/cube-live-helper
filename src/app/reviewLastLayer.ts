import { caseState, findAlgorithm, type Algorithm } from '../core/algorithms';
import { preAuf } from '../core/cases';
import { parseFaceTurn, type FaceTurn } from '../core/cube';
import { COLOR_NAMES, LL_FRAMES, U_TEXT, parseAlg, withUFirst, type Frame } from '../core/moves';
import {
  stageTime,
  statesAfter,
  subStageTime,
  type StageSplit,
  type SubStage,
} from '../core/timing';
import type { SavedLook, SavedSolve } from '../data/solve';
import { lookResult, moveText, savedStartAndTurns, subSplitsOf, yourMoves } from './solveFacts';
import { ownTimeText } from './solveText';
import { plural, turnsText } from './words';
import { NOT_FINISHED, type ReviewStep, isSkip, mainStep } from './reviewMain';

/** The OLL steps and PLL on the solve page. */

export const LOOK_NAMES: Record<SavedLook['step'], { row: string; title: string }> = {
  'oll-edges': { row: 'Edges', title: 'OLL edges' },
  'oll-corners': { row: 'Corners', title: 'OLL corners' },
  pll: { row: 'PLL', title: 'PLL' },
};

/** The looks of these steps, with their index in the solve's list. */
const looksOf = (solve: SavedSolve, steps: SavedLook['step'][]) =>
  (solve.lastLayer ?? []).filter((look) => steps.includes(look.step));

export function ollSteps(solve: SavedSolve): ReviewStep[] {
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

export function pllSteps(solve: SavedSolve): ReviewStep[] {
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
  const algorithm = findAlgorithm(look.step, look.name);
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
  // A look that was never finished ends where the next one starts, or with the solve.
  const looks = solve.lastLayer ?? [];
  const next = looks.find((other) => other.startTurn > look.startTurn);
  const to = look.endTurn ?? next?.startTurn ?? saved.turns.length - 1;
  const moves = yourMoves(solve, from, to, frame);
  return { moves, count: moves.length, asStandard: false, from, to, frame };
}
