import { describe, expect, it } from 'vitest';
import { NO_PENALTY } from '../core/timer';
import type { SavedLook, SavedSolve } from '../data/solve';
import { lastLayerLines, solveText } from './solveText';

const date = new Date(2026, 11, 17, 17, 37).getTime();

const noCube: SavedSolve = {
  format: 1,
  date,
  scramble: "R U2 F'",
  inspection: false,
  inspectionMs: null,
  penalty: NO_PENALTY,
  timeMs: 12340,
  stoppedBy: 'space',
  cubeConnected: false,
  startFacelets: null,
  resynced: false,
  turns: [],
  splits: null,
};

const withCube: SavedSolve = {
  ...noCube,
  inspection: true,
  inspectionMs: 9210,
  penalty: { plus2s: 1, dnf: false },
  timeMs: 17500,
  stoppedBy: 'cube',
  cubeConnected: true,
  resynced: true,
  turns: [
    { turn: 'F', at: 100 },
    { turn: 'L', at: 200 },
    { turn: "D'", at: 300 },
  ],
  splits: {
    cross: { at: 2100, moves: 7 },
    f2l: { at: 11500, moves: 38 },
    oll: { at: 14700, moves: 14 },
    pll: { at: 17500, moves: 15 },
  },
};

describe('solveText', () => {
  it('writes a solve with splits, turns and notes', () => {
    expect(solveText(withCube, 12)).toBe(
      [
        'Solve 12 · 19.50+ · 2026-12-17 17:37',
        "Scramble: R U2 F'",
        'Inspection: on, 9.21 s',
        'Cross   2.10   (2.10)   7 moves',
        'F2L     9.40   (11.50)  38 moves',
        'OLL     3.20   (14.70)  14 moves',
        'PLL     2.80   (17.50)  15 moves',
        "Turns: F L D'",
        'Notes: resynced',
      ].join('\n'),
    );
  });

  it('writes a solve without a cube', () => {
    expect(solveText(noCube, 3)).toBe(
      [
        'Solve 3 · 12.34 · 2026-12-17 17:37',
        "Scramble: R U2 F'",
        'Inspection: off',
        'No cube: total time only',
      ].join('\n'),
    );
  });

  it('shows +2, +4 and DNF in the first line', () => {
    const first = (s: SavedSolve) => solveText(s, 1).split('\n')[0];
    expect(first({ ...noCube, penalty: { plus2s: 1, dnf: false } })).toBe(
      'Solve 1 · 14.34+ · 2026-12-17 17:37',
    );
    expect(first({ ...noCube, penalty: { plus2s: 2, dnf: false } })).toBe(
      'Solve 1 · 16.34+4 · 2026-12-17 17:37',
    );
    expect(first({ ...noCube, penalty: { plus2s: 0, dnf: true } })).toBe(
      'Solve 1 · DNF(12.34) · 2026-12-17 17:37',
    );
  });

  it('marks a skipped stage', () => {
    const skipped: SavedSolve = {
      ...withCube,
      splits: { ...withCube.splits!, oll: { at: 11500, moves: 0 }, pll: null },
    };
    const lines = solveText(skipped, 1).split('\n');
    expect(lines[5]).toBe('OLL     skip   (11.50)  0 moves');
    expect(lines[6]).toBe('PLL     —');
  });
});

describe('lastLayerLines', () => {
  const look = (step: SavedLook['step'], name: string, extra: Partial<SavedLook> = {}) => ({
    step,
    name,
    front: 'green',
    startTurn: 0,
    endTurn: 1,
    wrongTurns: 0,
    followed: true,
    ...extra,
  });
  const withLooks = (lastLayer: SavedLook[] | null | undefined): SavedSolve => ({
    ...noCube,
    format: 2,
    lastLayer,
  });

  it('shows nothing for format 1 solves, null or empty looks', () => {
    expect(lastLayerLines(noCube)).toEqual([]);
    expect(lastLayerLines(withLooks(null))).toEqual([]);
    expect(lastLayerLines(withLooks([]))).toEqual([]);
  });

  it('joins the OLL looks with an arrow and shows PLL on its own line', () => {
    expect(
      lastLayerLines(
        withLooks([look('oll-edges', 'Line'), look('oll-corners', 'Sune'), look('pll', 'T')]),
      ),
    ).toEqual(['OLL: Line → Sune', 'PLL: T']);
  });

  it('uses the labels and notes wrong turns and own way', () => {
    expect(
      lastLayerLines(
        withLooks([
          look('oll-edges', 'Line'),
          look('oll-corners', 'U', { wrongTurns: 1 }),
          look('pll', 'T', { followed: false }),
        ]),
      ),
    ).toEqual(['OLL: Line → U (headlights) (1 wrong turn)', 'PLL: T (own way)']);
    expect(
      lastLayerLines(withLooks([look('oll-corners', 'L', { wrongTurns: 2, followed: false })])),
    ).toEqual(['OLL: L (bowtie) (2 wrong turns) (own way)']);
  });

  it('matches the spec examples', () => {
    expect(
      lastLayerLines(
        withLooks([
          look('oll-edges', 'Line'),
          look('oll-corners', 'Sune', { wrongTurns: 1 }),
          look('pll', 'T', { followed: false }),
        ]),
      ),
    ).toEqual(['OLL: Line → Sune (1 wrong turn)', 'PLL: T (own way)']);
  });

  it('shows only PLL when OLL was skipped, and a case name it does not know as is', () => {
    expect(lastLayerLines(withLooks([look('pll', 'Zz')]))).toEqual(['PLL: Zz']);
  });
});

describe('not finished looks', () => {
  const base = {
    format: 2 as const,
    date: 0,
    scramble: '',
    inspection: false,
    inspectionMs: null,
    penalty: NO_PENALTY,
    timeMs: 1,
    stoppedBy: 'space' as const,
    cubeConnected: true,
    startFacelets: null,
    resynced: false,
    turns: [],
    splits: null,
  };
  const look = (extra: Partial<SavedLook>): SavedLook => ({
    step: 'pll',
    name: 'T',
    front: 'green',
    startTurn: 0,
    endTurn: 5,
    wrongTurns: 0,
    followed: true,
    ...extra,
  });

  it('says "(not finished)" for a look with endTurn null, instead of "(own way)"', () => {
    expect(
      lastLayerLines({ ...base, lastLayer: [look({ endTurn: null, followed: false })] }),
    ).toEqual(['PLL: T (not finished)']);
  });

  it('keeps the wrong turns before "(not finished)"', () => {
    expect(
      lastLayerLines({
        ...base,
        lastLayer: [look({ endTurn: null, followed: false, wrongTurns: 2 })],
      }),
    ).toEqual(['PLL: T (2 wrong turns) (not finished)']);
  });

  it('still says "(own way)" for a reached look not followed', () => {
    expect(lastLayerLines({ ...base, lastLayer: [look({ followed: false })] })).toEqual([
      'PLL: T (own way)',
    ]);
  });
});
