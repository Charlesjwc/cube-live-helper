import { formatResult, formatTime } from '../core/timer';
import { STAGES, type Stage } from '../core/stages';
import { isSkip, stageTime, type StageSplit, type SubStage } from '../core/timing';
import type { TimedPart, TimedTry } from '../core/timedTries';
import type { FaceTurn } from '../core/cube';
import { findAlgorithm } from '../core/algorithms';
import { PAIR_NAMES, type CaseStatus } from '../core/f2l';
import { withUFirst } from '../core/moves';
import type { PairReview } from '../core/f2lReview';
import type { SavedLook, SavedSolve } from '../data/solve';
import { turnsText, uncapitalize } from './words';
import {
  crossReviewOf,
  f2lReviews,
  inWithCross,
  lookResult,
  tookNoTurns,
  triesOf,
  uTurnsText,
  yourCrossMoves,
  yourPairMoves,
} from './solveFacts';

/** The words for a saved solve: the names of its steps, times and dates, and the text to copy. */

export const STAGE_NAMES: Record<Stage, string> = {
  cross: 'Cross',
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL',
};

/** A part's own time as text: "skip" when it was skipped (isSkip), a dash when not reached. */
export function ownTimeText(
  part: Stage | SubStage,
  own: number | null,
  split: StageSplit | null,
  resynced: boolean,
): string {
  if (own === null || split === null) return '—';
  return isSkip(part, own, split, resynced) ? 'skip' : formatTime(own);
}

/** A try's own time as text; `end` is now while you are on it. */
export function tryTimeText(t: TimedTry, end = t.end): string {
  if (end === null) return '—';
  if (t.mistake) return formatTime(end - t.start); // Never a skip, however short.
  return ownTimeText(t.stage, end - t.start, { at: end, moves: t.moves }, !t.turnsKnown);
}

/** A pair's or OLL step's own time as text; a dash when it isn't finished. */
export function partTimeText({ part, start, end, moves, failed }: TimedPart): string {
  if (start === null || end === null) return '—';
  return failed
    ? formatTime(end - start)
    : ownTimeText(part, end - start, { at: end, moves }, false);
}

/** "15 turns" for a try; for a PLL skip its last U turn and time instead, "U 0.45". */
export function tryTurnsText(t: TimedTry): string {
  if (t.end === null) return '';
  const skipped = t.stage === 'pll' && tryTimeText(t) === 'skip';
  return skipped ? skipEndText(t.turns, t.end - t.start, t.moves) : turnsText(t.moves);
}

/** What came after a PLL skip: "U 0.45", or "0 turns" when nothing did. */
const skipEndText = (turns: FaceTurn[], own: number, moves: number): string =>
  own > 0 || moves > 0 ? `${uTurnsText(turns)} ${formatTime(own)}`.trim() : turnsText(0);

/** "15 turns" for a stage; for a PLL skip its last U turn and time instead, "U 0.45". */
export function stageTurnsText(solve: SavedSolve, stage: Stage): string {
  const split = solve.splits?.[stage];
  if (!split) return '';
  const own = stageTime(solve.splits!, stage)!;
  if (stage !== 'pll' || !isSkip(stage, own, split, solve.resynced)) return turnsText(split.moves);
  return skipEndText(triesOf(solve)!.at(-1)!.turns, own, split.moves);
}

/** "Dec 17, 5:37 PM" */
export function rowDate(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** The text the Copy button puts on the clipboard, for pasting into a chat or a note. */
export function solveText(solve: SavedSolve, number: number): string {
  const lines = [
    `Solve ${number} · ${formatResult(solve.timeMs, solve.penalty)} · ${dateTime(solve.date)}`,
    `Scramble: ${solve.scramble}`,
    `Inspection: ${solve.inspection && solve.inspectionMs !== null ? 'on, ' : ''}${inspectionText(solve)}`,
  ];
  const { splits } = solve;
  if (!splits) {
    lines.push('No cube: total time only');
  } else {
    for (const stage of STAGES) {
      const split = splits[stage];
      const name = STAGE_NAMES[stage].padEnd(8);
      if (!split) {
        lines.push(`${name}—`);
        continue;
      }
      const ownText = ownTimeText(stage, stageTime(splits, stage), split, solve.resynced);
      const moves = stageTurnsText(solve, stage);
      lines.push(`${name}${ownText.padEnd(7)}${`(${formatTime(split.at)})`.padEnd(9)}${moves}`);
    }
    lines.push(...stepsLine(solve));
    const cross = crossReviewOf(solve);
    if (cross) lines.push(crossLine(yourCrossMoves(solve).length, cross.shortest.length));
    const f2l = f2lReviews(solve);
    if (f2l) lines.push(f2lLine(solve, f2l));
    lines.push(...lastLayerLines(solve));
    lines.push(`Turns: ${solve.turns.map((t) => t.turn).join(' ')}`);
  }
  if (solve.resynced) lines.push('Notes: resynced');
  return lines.join('\n');
}

/** "Steps: Cross 4.10, F2L 19.80, OLL (mistake) 5.20, F2L 8.40, ..."; none without a mistake. */
function stepsLine(solve: SavedSolve): string[] {
  const tries = triesOf(solve)!;
  if (!tries.some((t) => t.mistake)) return [];
  const texts = tries.map(
    (t) => `${STAGE_NAMES[t.stage]}${t.mistake ? ' (mistake)' : ''} ${tryTimeText(t)}`,
  );
  return [`Steps: ${texts.join(', ')}`];
}

/** "9.21 s", "on" when the time isn't known, or "off". */
export function inspectionText({ inspection, inspectionMs }: SavedSolve): string {
  if (!inspection) return 'off';
  return inspectionMs === null ? 'on' : `${formatTime(inspectionMs)} s`;
}

/** Local date and time as 2026-12-17 17:37. */
function dateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/**
 * The last-layer lines of the copied text: "OLL: Line → Sune (1 wrong turn)" and "PLL: T (your own
 * way)". None for format 1 solves or when there are no looks.
 */
function lastLayerLines(solve: SavedSolve): string[] {
  const looks = solve.lastLayer ?? [];
  const line = (name: string, some: SavedLook[]) =>
    some.length > 0 ? [`${name}: ${some.map((look) => lookText(solve, look)).join(' → ')}`] : [];
  return [
    ...line(
      'OLL',
      looks.filter((look) => look.step !== 'pll'),
    ),
    ...line(
      'PLL',
      looks.filter((look) => look.step === 'pll'),
    ),
  ];
}

function lookText(solve: SavedSolve, look: SavedLook): string {
  const label = findAlgorithm(look.step, look.name)?.label;
  const { verdict } = lookResult(solve, look);
  const result = verdict === 'Right' ? '' : ` (${uncapitalize(verdict)})`;
  return (label ?? look.name) + result;
}

/**
 * The standard algorithm, the U turn to make first included. A U turn right before a `d` is one
 * turn for the cube, so the two are in brackets: "(U d) R' U2 R".
 */
export function standardText(status: CaseStatus): string {
  return withUFirst(status.pre, status.alg).replace(/(U[2']?) (d[2']?)/g, '($1 $2)');
}

/** "Cross: 8 turns (shortest 6)", or "Cross: 6 turns (shortest)" when they are equal. */
export function crossLine(yours: number, shortest: number): string {
  return `Cross: ${turnsText(yours)} (${yours === shortest ? 'shortest' : `shortest ${shortest}`})`;
}

/**
 * "F2L: green-red 17 (standard), green-orange 5 (own way, 14 turns, standard 7), blue-red stuck
 * (9 turns)"
 */
export function f2lLine(solve: SavedSolve, reviews: PairReview[]): string {
  const parts = reviews.map((r, i) => {
    const name = PAIR_NAMES[r.pair];
    if (inWithCross(reviews, i)) return `${name} already in`;
    if (tookNoTurns(r)) return `${name} together with the pair before`;
    const yours = turnsText(yourPairMoves(solve, r).length);
    if (r.status.kind === 'solved') return `${name} went in earlier (${yours})`;
    if (r.status.kind === 'stuck') return `${name} stuck (${yours})`;
    const how = r.standard ? 'standard' : `own way, ${yours}, standard ${r.standardMoves}`;
    return `${name} ${r.status.f2lCase.number} (${how})`;
  });
  return `F2L: ${parts.join(', ')}`;
}

/** What an import did: "Added 12 solves. 3 were already here." */
export function importText(added: number, alreadyHere: number): string {
  const solves = (n: number) => `${n} ${n === 1 ? 'solve' : 'solves'}`;
  if (added === 0 && alreadyHere === 0) return 'The file has no solves.';
  if (added === 0) {
    return alreadyHere === 1
      ? 'Nothing to add: the 1 solve is already here.'
      : `Nothing to add: all ${alreadyHere} solves are already here.`;
  }
  const here =
    alreadyHere === 0 ? '' : ` ${alreadyHere} ${alreadyHere === 1 ? 'was' : 'were'} already here.`;
  return `Added ${solves(added)}.${here}`;
}
