import { describe, expect, it } from 'vitest';
import { exportFileName, exportText } from './export';
import { makeSolve } from './testSolve.fixture';

describe('export', () => {
  it('writes JSON with the header and the solves oldest first', () => {
    const now = new Date('2026-12-18T10:00:00Z');
    const solves = [
      makeSolve(3000, { id: 3 }),
      makeSolve(1000, { id: 1 }),
      makeSolve(2000, { id: 2 }),
    ];
    const text = exportText(solves, now);
    expect(text).toContain('\n  "app"');
    const back = JSON.parse(text);
    expect(back.app).toBe('cube-live-helper');
    expect(back.format).toBe(2);
    expect(back.exportedAt).toBe('2026-12-18T10:00:00.000Z');
    expect(back.solves.map((s: { id: number }) => s.id)).toEqual([1, 2, 3]);
    expect(back.solves[0]).toEqual(makeSolve(1000, { id: 1 }));
  });

  it('exports format 1 and format 2 solves as stored', () => {
    const old = makeSolve(1000, { id: 1 });
    const look = {
      step: 'oll-corners' as const,
      name: 'Sune',
      front: 'green',
      startTurn: 3,
      endTurn: 10,
      wrongTurns: 0,
      followed: true,
    };
    const fresh = makeSolve(2000, { id: 2, format: 2, lastLayer: [look] });
    const back = JSON.parse(exportText([fresh, old], new Date()));
    expect(back.solves[0]).toEqual(old);
    expect(back.solves[0].lastLayer).toBeUndefined();
    expect(back.solves[1]).toEqual(fresh);
    expect(back.solves[1].lastLayer).toEqual([look]);
  });

  it('names the file by the local date', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 30))).toBe('cube-solves-2026-01-05.json');
  });
});
