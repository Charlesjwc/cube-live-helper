import { formatResult, formatTime } from '../core/timer';
import { STAGES, type Stage } from '../core/stages';
import { computeSubSplits, stageTime, type SubSplits } from '../core/timing';
import { ALGORITHMS } from '../core/algorithms';
import {
  applyTurn,
  fromFacelets,
  parseFaceTurn,
  type CubeState,
  type FaceTurn,
} from '../core/cube';
import { reviewCross, type CrossReview } from '../core/cross';
import { PAIR_NAMES } from '../core/f2l';
import { reviewF2l, type PairReview } from '../core/f2lReview';
import type { SavedLook, SavedSolve } from '../data/solve';

export const STAGE_NAMES: Record<Stage, string> = {
  cross: 'Cross',
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL',
};

/** The text the Copy button puts on the clipboard, for pasting into a chat or a note. */
export function solveText(solve: SavedSolve, number: number): string {
  const lines = [
    `Solve ${number} · ${formatResult(solve.timeMs, solve.penalty)} · ${dateTime(solve.date)}`,
    `Scramble: ${solve.scramble}`,
    inspectionText(solve),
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
      const own = stageTime(splits, stage)!;
      const ownText = own === 0 && split.moves === 0 ? 'skip' : formatTime(own);
      const moves = `${split.moves} ${split.moves === 1 ? 'move' : 'moves'}`;
      lines.push(`${name}${ownText.padEnd(7)}${`(${formatTime(split.at)})`.padEnd(9)}${moves}`);
    }
    const cross = crossReviewOf(solve);
    if (cross) lines.push(crossLine(cross));
    const f2l = f2lReviews(solve);
    if (f2l) lines.push(f2lLine(f2l));
    lines.push(`Turns: ${solve.turns.map((t) => t.turn).join(' ')}`);
  }
  if (solve.resynced) lines.push('Notes: resynced');
  return lines.join('\n');
}

/** "Inspection: on, 9.21 s" or "Inspection: off". */
export function inspectionText(solve: SavedSolve): string {
  if (!solve.inspection) return 'Inspection: off';
  if (solve.inspectionMs === null) return 'Inspection: on';
  return `Inspection: on, ${formatTime(solve.inspectionMs)} s`;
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
 * The last-layer lines of the solve details: "OLL: Line → Sune (1 wrong turn)", "PLL: T (own
 * way)", and "(not finished)" for a look whose step was never reached. None for format 1 solves or when there are no looks.
 */
export function lastLayerLines(solve: SavedSolve): string[] {
  const looks = solve.lastLayer ?? [];
  const lines: string[] = [];
  const oll = looks.filter((l) => l.step !== 'pll');
  const pll = looks.filter((l) => l.step === 'pll');
  if (oll.length > 0) lines.push(`OLL: ${oll.map(lookText).join(' → ')}`);
  if (pll.length > 0) lines.push(`PLL: ${pll.map(lookText).join(' → ')}`);
  return lines;
}

function lookText(look: SavedLook): string {
  const label = ALGORITHMS.find((a) => a.step === look.step && a.name === look.name)?.label;
  let text = label ?? look.name;
  if (look.wrongTurns > 0) {
    text += ` (${look.wrongTurns} wrong ${look.wrongTurns === 1 ? 'turn' : 'turns'})`;
  }
  if (look.endTurn === null) text += ' (not finished)';
  else if (!look.followed) text += ' (own way)';
  return text;
}

/**
 * The F2L pairs of a solve in the order they went in, worked out from its saved start and
 * turns (spec docs/specs/v0.4-f2l-review.md). Null when not available: no start stickers, no
 * turns, a resync, or nothing to list.
 */
export function f2lReviews(solve: SavedSolve): PairReview[] | null {
  const saved = savedStartAndTurns(solve);
  if (!saved) return null;
  const reviews = reviewF2l(saved.start, saved.turns);
  return reviews.length > 0 ? reviews : null;
}

/**
 * Your cross compared with the shortest one, worked out from the solve's saved start and turns
 * (spec docs/specs/v0.5-cross-review.md). Null when not available: no start stickers, no turns,
 * a resync, the cross done at the start or never done.
 */
export function crossReviewOf(solve: SavedSolve): CrossReview | null {
  const saved = savedStartAndTurns(solve);
  return saved ? reviewCross(saved.start, saved.turns) : null;
}

/**
 * The splits of each F2L pair and OLL step, worked out from the solve's saved start, turns and
 * times (spec docs/specs/v1.0-pair-splits.md). Null when not available: no start stickers, no
 * turns or a resync.
 */
export function subSplitsOf(solve: SavedSolve): SubSplits | null {
  const saved = savedStartAndTurns(solve);
  if (!saved) return null;
  let state = saved.start;
  const states = saved.turns.map((turn) => (state = applyTurn(state, turn)));
  return computeSubSplits({ ...saved, states, times: solve.turns.map((t) => t.at) });
}

/** The solve's start and turns, or null for no start stickers, no turns, a resync or a bad turn. */
function savedStartAndTurns(solve: SavedSolve): { start: CubeState; turns: FaceTurn[] } | null {
  if (!solve.startFacelets || solve.turns.length === 0 || solve.resynced) return null;
  const start = fromFacelets(solve.startFacelets);
  if (!start) return null;
  const turns: FaceTurn[] = [];
  for (const t of solve.turns) {
    const turn = parseFaceTurn(t.turn);
    if (!turn) return null;
    turns.push(turn);
  }
  return { start, turns };
}

/** "Cross: 7 turns (shortest 4)", or "Cross: 4 turns (shortest)" when they are equal. */
export function crossLine(r: CrossReview): string {
  const shortest =
    r.yours.length === r.shortest.length ? 'shortest' : `shortest ${r.shortest.length}`;
  return `Cross: ${turnsText(r.yours.length)} (${shortest})`;
}

/** How many turns a review covers. */
export const reviewTurnCount = (r: PairReview) => r.toTurn - r.fromTurn + 1;

const turnsText = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** "F2L: green-red 17 (standard), green-orange 5 (own way, 14 turns), blue-red stuck (9 turns)" */
export function f2lLine(reviews: PairReview[]): string {
  const parts = reviews.map((r) => {
    const name = PAIR_NAMES[r.pair];
    const n = turnsText(reviewTurnCount(r));
    if (r.status.kind === 'stuck') return `${name} stuck (${n})`;
    const number = r.status.f2lCase.number;
    return r.standard ? `${name} ${number} (standard)` : `${name} ${number} (own way, ${n})`;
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
