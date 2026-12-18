/** The export of every solve as a JSON file. The page (D1) turns this text into a download. */

import type { SavedSolve } from './solve';

/** JSON indented with 2 spaces, solves oldest first. */
export function exportText(solves: SavedSolve[], now: Date): string {
  const oldestFirst = [...solves].sort((a, b) => a.date - b.date);
  return JSON.stringify(
    { app: 'cube-live-helper', format: 1, exportedAt: now.toISOString(), solves: oldestFirst },
    null,
    2,
  );
}

/** cube-solves-YYYY-MM-DD.json, in the local date. */
export function exportFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `cube-solves-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}
