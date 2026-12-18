import { formatResult, formatTime } from '../core/timer';
import { STAGES, type Stage } from '../core/stages';
import { stageTime } from '../core/timing';
import { ALGORITHMS } from '../core/algorithms';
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
