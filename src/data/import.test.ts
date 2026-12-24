import { describe, expect, it } from 'vitest';
import { exportText } from './export';
import { parseImport } from './import';
import { makeSolve } from './testSolve.fixture';
import type { SavedSolve } from './solve';

const full: SavedSolve = makeSolve(2000, {
  format: 2,
  inspection: true,
  inspectionMs: 9210,
  penalty: { plus2s: 1, dnf: false },
  stoppedBy: 'cube',
  cubeConnected: true,
  startFacelets: 'U'.repeat(54),
  turns: [{ turn: "R'", at: 120 }],
  splits: { cross: { at: 120, moves: 1 }, f2l: { at: 300, moves: 4 }, oll: null, pll: null },
  lastLayer: [
    {
      step: 'oll-corners',
      name: 'Sune',
      front: 'green',
      startTurn: 3,
      endTurn: null,
      wrongTurns: 0,
      followed: false,
    },
  ],
});

/** An export file's text with some of its own fields, or of its solve's, replaced. */
const fileText = (file: object, solve: object = {}) =>
  JSON.stringify({
    app: 'cube-live-helper',
    format: 2,
    exportedAt: '2026-12-24T10:00:00.000Z',
    solves: [{ ...full, ...solve }],
    ...file,
  });

const NOT_OURS = { ok: false, reason: 'not-ours' };
const NEWER = { ok: false, reason: 'newer' };

describe('parseImport', () => {
  it('reads back what exportText writes, without the ids', () => {
    const old = makeSolve(1000); // format 1, no lastLayer
    const noLooks = makeSolve(3000, { format: 2, lastLayer: null });
    const text = exportText(
      [
        { ...noLooks, id: 9 },
        { ...full, id: 7 },
        { ...old, id: 3 },
      ],
      new Date(),
    );
    const back = parseImport(text);
    expect(back).toEqual({ ok: true, solves: [old, full, noLooks] });
    if (back.ok) for (const solve of back.solves) expect(solve).not.toHaveProperty('id');
  });

  it('reads a file with no solves', () => {
    expect(parseImport(exportText([], new Date()))).toEqual({ ok: true, solves: [] });
  });

  it('counts solves with the same date once, the first', () => {
    const text = exportText(
      [makeSolve(1000, { timeMs: 1 }), makeSolve(1000, { timeMs: 2 })],
      new Date(),
    );
    expect(parseImport(text)).toEqual({ ok: true, solves: [makeSolve(1000, { timeMs: 1 })] });
  });

  it('refuses a file that is not an export of this app', () => {
    for (const text of ['', 'hello', '[]', 'null', '3', '{}', fileText({ app: 'csTimer' })]) {
      expect(parseImport(text), text).toEqual(NOT_OURS);
    }
    for (const format of [0, -1, 1.5, '2', null, undefined]) {
      expect(parseImport(fileText({ format })), String(format)).toEqual(NOT_OURS);
    }
    for (const solves of [undefined, null, {}, [null], ['x'], [full, {}]]) {
      expect(parseImport(fileText({ solves })), JSON.stringify(solves)).toEqual(NOT_OURS);
    }
  });

  it('refuses the whole file for one bad field', () => {
    expect(parseImport(fileText({}))).toEqual({ ok: true, solves: [full] });
    const look = full.lastLayer![0];
    const bad: Record<string, unknown>[] = [
      // Every required field missing.
      ...Object.keys(makeSolve(0)).map((key) => ({ [key]: undefined })),
      { format: 0 },
      { date: '2026-12-24' },
      { scramble: 5 },
      { inspection: 'on' },
      { inspectionMs: '9210' },
      { penalty: null },
      { penalty: { plus2s: '1', dnf: false } },
      { penalty: { plus2s: 1 } },
      { timeMs: null },
      { stoppedBy: 'hand' },
      { cubeConnected: 1 },
      { startFacelets: 54 },
      { resynced: null },
      { turns: "R'" },
      { turns: ["R'"] },
      { turns: [{ turn: 'R' }] },
      { splits: [] },
      { splits: { ...full.splits, pll: undefined } },
      { splits: { ...full.splits, cross: { at: 1 } } },
      { lastLayer: 'Sune' },
      { lastLayer: [{ ...look, step: 'cross' }] },
      { lastLayer: [{ ...look, name: 1 }] },
      { lastLayer: [{ ...look, front: undefined }] },
      { lastLayer: [{ ...look, startTurn: null }] },
      { lastLayer: [{ ...look, endTurn: '3' }] },
      { lastLayer: [{ ...look, wrongTurns: null }] },
      { lastLayer: [{ ...look, followed: undefined }] },
    ];
    for (const change of bad) {
      const text = fileText({}, change);
      expect(parseImport(text), `${Object.keys(change)}: ${text}`).toEqual(NOT_OURS);
    }
  });

  it('says when the file or a solve comes from a newer version, whatever its fields', () => {
    expect(parseImport(fileText({ format: 3 }))).toEqual(NEWER);
    expect(parseImport(fileText({ format: 3, solves: 'changed' }))).toEqual(NEWER);
    expect(parseImport(fileText({}, { format: 3, penalty: 'changed' }))).toEqual(NEWER);
    expect(parseImport(fileText({ app: 'csTimer', format: 3 }))).toEqual(NOT_OURS);
  });
});
