/**
 * Reading an export file back (rules in docs/TECH.md section 4). It checks every field of every
 * solve by hand, so a file that isn't ours, or was changed badly, never reaches the database.
 */

import type { Step } from '../core/algorithms';
import { STAGES } from '../core/stages';
import type { SavedSolve } from './solve';

export type ImportFile =
  { ok: true; solves: SavedSolve[] } | { ok: false; reason: 'not-ours' | 'newer' };

/** The newest solve and file format this version can read. */
const NEWEST_FORMAT = 2;

type Fields = Record<string, unknown>;

const isObject = (x: unknown): x is Fields =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isString = (x: unknown) => typeof x === 'string';
const isNumber = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const isBoolean = (x: unknown) => typeof x === 'boolean';
const isFormat = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1;
const isNewer = (x: unknown) => isFormat(x) && x > NEWEST_FORMAT;
const orNull = (check: (x: unknown) => boolean) => (x: unknown) => x === null || check(x);
const listOf = (check: (x: unknown) => boolean) => (x: unknown) =>
  Array.isArray(x) && x.every(check);

const isPenalty = (x: unknown) => isObject(x) && isNumber(x.plus2s) && isBoolean(x.dnf);
const isTurn = (x: unknown) => isObject(x) && isString(x.turn) && isNumber(x.at);
const isSplit = (x: unknown) => isObject(x) && isNumber(x.at) && isNumber(x.moves);
const isSplits = (x: unknown) => isObject(x) && STAGES.every((stage) => orNull(isSplit)(x[stage]));

const STEPS: readonly Step[] = ['oll-edges', 'oll-corners', 'pll'];
const isLook = (x: unknown) =>
  isObject(x) &&
  STEPS.includes(x.step as Step) &&
  isString(x.name) &&
  orNull(isString)(x.front) &&
  isNumber(x.startTurn) &&
  orNull(isNumber)(x.endTurn) &&
  isNumber(x.wrongTurns) &&
  isBoolean(x.followed);

/** Every required field of SavedSolve, with the right type. */
const isSolve = (x: unknown) =>
  isObject(x) &&
  isFormat(x.format) &&
  isNumber(x.date) &&
  isString(x.scramble) &&
  isBoolean(x.inspection) &&
  orNull(isNumber)(x.inspectionMs) &&
  isPenalty(x.penalty) &&
  isNumber(x.timeMs) &&
  (x.stoppedBy === 'space' || x.stoppedBy === 'cube') &&
  isBoolean(x.cubeConnected) &&
  orNull(isString)(x.startFacelets) &&
  isBoolean(x.resynced) &&
  listOf(isTurn)(x.turns) &&
  orNull(isSplits)(x.splits) &&
  // Format 1 solves have no lastLayer.
  (x.lastLayer === undefined || orNull(listOf(isLook))(x.lastLayer));

/** Read an export file's text. Pure: it saves nothing. */
export function parseImport(text: string): ImportFile {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-ours' };
  }
  if (!isObject(file) || file.app !== 'cube-live-helper') return { ok: false, reason: 'not-ours' };
  const { format, solves } = file;
  // Before the fields: a newer version may have changed them.
  const newerSolve =
    Array.isArray(solves) && solves.some((solve) => isObject(solve) && isNewer(solve.format));
  if (isNewer(format) || newerSolve) return { ok: false, reason: 'newer' };
  if (!isFormat(format) || !listOf(isSolve)(solves)) return { ok: false, reason: 'not-ours' };

  const byDate = new Map<number, SavedSolve>();
  for (const { id: _, ...solve } of solves as SavedSolve[]) {
    if (!byDate.has(solve.date)) byDate.set(solve.date, solve);
  }
  return { ok: true, solves: [...byDate.values()] };
}
