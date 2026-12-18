import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addSolve, deleteSolve, listSolves, setPenalty } from './db';
import { makeSolve } from './testSolve.fixture';

describe('solve database', () => {
  beforeEach(async () => {
    for (const s of await listSolves()) await deleteSolve(s.id!);
  });

  it('lists added solves newest first, with ids', async () => {
    const a = await addSolve(makeSolve(1000, { timeMs: 1 }));
    const b = await addSolve(makeSolve(3000, { timeMs: 3 }));
    const c = await addSolve(makeSolve(2000, { timeMs: 2 }));
    const list = await listSolves();
    expect(list.map((s) => s.id)).toEqual([b, c, a]);
    expect(list.map((s) => s.timeMs)).toEqual([3, 2, 1]);
  });

  it('changes only the penalty', async () => {
    const id = await addSolve(makeSolve(1000));
    const other = await addSolve(makeSolve(2000));
    await setPenalty(id, { plus2s: 1, dnf: false });
    const list = await listSolves();
    const changed = list.find((s) => s.id === id)!;
    expect(changed).toEqual({ ...makeSolve(1000), id, penalty: { plus2s: 1, dnf: false } });
    expect(list.find((s) => s.id === other)).toEqual({ ...makeSolve(2000), id: other });
  });

  it('deletes only that solve', async () => {
    const a = await addSolve(makeSolve(1000));
    const b = await addSolve(makeSolve(2000));
    await deleteSolve(a);
    expect((await listSolves()).map((s) => s.id)).toEqual([b]);
  });
});
