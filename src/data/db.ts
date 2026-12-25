/**
 * The solve database.
 *
 * IndexedDB is a database built into the browser that keeps data after the page closes. Its own
 * API is clumsy, so we use Dexie: we declare a table once (`solves`, numbered automatically,
 * searchable by date) and then call simple functions on it. Every call returns a Promise: the
 * answer comes a moment later, so callers `await` it.
 */

import Dexie, { type EntityTable } from 'dexie';
import type { Penalty } from '../core/timer';
import type { SavedSolve } from './solve';

const db = new Dexie('cube-live-helper') as Dexie & {
  solves: EntityTable<SavedSolve, 'id'>;
};

// Version 1: one table. '++id' numbers each solve automatically; 'date' lets us sort by date.
db.version(1).stores({ solves: '++id, date' });

/** Save a solve; returns the number the database gave it. */
export async function addSolve(solve: SavedSolve): Promise<number> {
  return (await db.solves.add(solve)) as number;
}

/**
 * Add the solves whose start time isn't in the database yet; the ones already here stay as they
 * are. It is one transaction: if anything fails, nothing is added.
 */
export function importSolves(
  solves: SavedSolve[],
): Promise<{ added: number; alreadyHere: number }> {
  return db.transaction('rw', db.solves, async () => {
    const here = new Set(await db.solves.orderBy('date').keys());
    const missing = solves.filter((solve) => !here.has(solve.date));
    await db.solves.bulkAdd(missing);
    return { added: missing.length, alreadyHere: solves.length - missing.length };
  });
}

/** Every saved solve, newest first. */
export function listSolves(): Promise<SavedSolve[]> {
  return db.solves.orderBy('date').reverse().toArray();
}

/** Change only the penalty of one solve. */
export async function setPenalty(id: number, penalty: Penalty): Promise<void> {
  await db.solves.update(id, { penalty });
}

/** Remove one solve. */
export function deleteSolve(id: number): Promise<void> {
  return db.solves.delete(id);
}
