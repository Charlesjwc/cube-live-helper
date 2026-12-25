import { formatResult, formatTime } from '../core/timer';
import { STAGES, type Stage } from '../core/stages';
import {
  computeSubSplits,
  groupMoves,
  stageTime,
  statesAfter,
  type SubSplits,
} from '../core/timing';
import { ALGORITHMS } from '../core/algorithms';
import { fromFacelets, parseFaceTurn, type CubeState, type FaceTurn } from '../core/cube';
import { CROSS_HOLD, reviewCross, type CrossReview } from '../core/cross';
import { PAIR_NAMES, pairFrame, type PairStatus } from '../core/f2l';
import { userTurnText, type Frame } from '../core/moves';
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
    if (cross) lines.push(crossLine(yourCrossMoves(solve).length, cross.shortest.length));
    const f2l = f2lReviews(solve);
    if (f2l) lines.push(f2lLine(solve, f2l));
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
 * The F2L pairs of a solve, one for each Pair split, worked out from its saved start and
 * turns (spec docs/specs/v1.0-solve-review.md). Null when not available: no start stickers, no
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
  const states = statesAfter(saved.start, saved.turns);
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

/**
 * One move in your notation for the hold: its turns added up (`R R` is `R2`), or in brackets when
 * they cancel out: `(F F')`.
 */
export function moveText(move: FaceTurn[], frame: Frame): string {
  const amount = move.reduce((sum, turn) => sum + turn.amount, 0) % 4;
  if (amount === 0) return `(${move.map((turn) => userTurnText(turn, frame)).join(' ')})`;
  return userTurnText({ face: move[0].face, amount: amount as 1 | 2 | 3 }, frame);
}

/** Your moves in turns `from` to `to`, one text per move. */
function yourMoves(solve: SavedSolve, from: number, to: number, frame: Frame): string[] {
  const turns = savedStartAndTurns(solve)?.turns ?? [];
  return groupMoves(turns.slice(from, to + 1)).map((move) => moveText(move, frame));
}

/** Your cross, one text per move, held white down with green in front; [] when not available. */
export function yourCrossMoves(solve: SavedSolve): string[] {
  const review = crossReviewOf(solve);
  return review ? yourMoves(solve, 0, review.crossTurn, CROSS_HOLD) : [];
}

/**
 * Your moves for one pair, one text per move, in the pair's hold. When the review is `joined`,
 * the first one is counted in the pair before in the splits table.
 */
export function yourPairMoves(solve: SavedSolve, review: PairReview): string[] {
  return yourMoves(solve, review.fromTurn, review.toTurn, pairFrame(review.pair));
}

/**
 * "Yours (8): U' R U R' U R U' R' · as short as the standard". A joined move is not in the first
 * number, which is the one in the splits table, but it counts when comparing with the standard.
 */
export function yourPairLine(solve: SavedSolve, review: PairReview): string {
  const moves = yourPairMoves(solve, review);
  const { joined, standard, standardMoves } = review;
  const count = joined
    ? `${moves.length - 1}, plus 1 joined to the pair before`
    : `${moves.length}`;
  let compared = '';
  if (standardMoves !== null && moves.length <= standardMoves) {
    // Done as the standard can be one move lower, when a U turn and the d after it cancel out.
    const shorter = moves.length < standardMoves && !standard;
    compared = shorter ? ' · shorter than the standard' : ' · as short as the standard';
  }
  return `Yours (${count}): ${moves.join(' ')}${compared}`;
}

const PRE_TEXT = ['', 'U', 'U2', "U'"];

/**
 * The standard algorithm, the U turn to make first included. A U turn right before a `d` is one
 * turn for the cube, so the two are in brackets: "(U d) R' U2 R".
 */
export function standardText(status: Extract<PairStatus, { kind: 'case' }>): string {
  const text = [PRE_TEXT[status.pre], status.alg].filter(Boolean).join(' ');
  return text.replace(/(U[2']?) (d[2']?)/g, '($1 $2)');
}

const movesText = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`;

/** "Cross: 8 moves (shortest 6)", or "Cross: 6 moves (shortest)" when they are equal. */
export function crossLine(yours: number, shortest: number): string {
  return `Cross: ${movesText(yours)} (${yours === shortest ? 'shortest' : `shortest ${shortest}`})`;
}

/** True when the pair took no turns of its own: a "skip" in the splits table. */
export const tookNoTurns = (review: PairReview): boolean => review.toTurn < review.fromTurn;

/** True when the pair at `index` in the list was home when the cross was done. */
export const inWithCross = (reviews: PairReview[], index: number): boolean =>
  reviews.slice(0, index + 1).every(tookNoTurns);

/**
 * "F2L: green-red 17 (standard), green-orange 5 (own way, 14 moves, standard 7), blue-red stuck
 * (9 moves)"
 */
export function f2lLine(solve: SavedSolve, reviews: PairReview[]): string {
  const parts = reviews.map((r, i) => {
    const name = PAIR_NAMES[r.pair];
    if (inWithCross(reviews, i)) return `${name} already in`;
    if (tookNoTurns(r)) return `${name} together with the pair before`;
    const yours = movesText(yourPairMoves(solve, r).length);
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
