import { formatResult, formatTime } from '../core/timer';
import { STAGES, type Stage } from '../core/stages';
import { stageTime } from '../core/timing';
import type { SavedSolve } from '../data/solve';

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
