import { describe, expect, it } from 'vitest';
import { NO_PENALTY } from '../core/timer';
import type { SavedLook, SavedSolve } from '../data/solve';
import { SOLVED, applyAlg, formatFaceTurn, toFacelets } from '../core/cube';
import { recognizePairs, pairFrame, type PairStatus } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { casePosition, turnsOf } from '../core/f2l.fixture';
import { bestCross, crossDistance } from '../core/cross';
import { CROSS, F2L, OLL, PLL, SCRAMBLE } from '../core/knownSolve.fixture';
import {
  crossLine,
  crossReviewOf,
  f2lLine,
  f2lReviews,
  importText,
  lastLayerLines,
  solveText,
  subSplitsOf,
} from './solveText';

const TURN_TEXTS = ['U', 'R', 'F', 'D', 'L', 'B'].flatMap((f) => [f, `${f}'`, `${f}2`]);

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

describe('the F2L review', () => {
  type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
  // Pair 0 (green-red) as case 1, the other pairs solved; its shown algorithm puts it in.
  const start = casePosition(0, 1, 0);
  const status = recognizePairs(start)![0] as CaseStatus;
  const shown = turnsOf(status.alg, pairFrame(0)).map(formatFaceTurn);
  const f2lSolve: SavedSolve = {
    ...withCube,
    resynced: false,
    startFacelets: toFacelets(start),
    turns: shown.map((turn, i) => ({ turn, at: 100 * (i + 1) })),
  };

  it('adds an F2L line after the splits', () => {
    expect(status.pre).toBe(0);
    const lines = solveText(f2lSolve, 3).split('\n');
    expect(lines[lines.length - 2]).toBe('F2L: green-red 1 (standard)');
    expect(lines[lines.length - 1]).toBe(`Turns: ${shown.join(' ')}`);
  });

  it('has no F2L line for a resynced solve, one with no start stickers or no turns', () => {
    for (const s of [
      { ...f2lSolve, resynced: true },
      { ...f2lSolve, startFacelets: null },
      { ...f2lSolve, turns: [] },
    ]) {
      expect(f2lReviews(s)).toBeNull();
      expect(solveText(s, 3)).not.toContain('F2L:');
    }
    expect(f2lReviews(f2lSolve)).toHaveLength(1);
  });

  it('writes standard, own way and stuck pairs', () => {
    const base = { solvedBefore: [], fromTurn: 0 };
    const reviews: PairReview[] = [
      {
        ...base,
        pair: 0,
        status: { ...status, f2lCase: { ...status.f2lCase, number: 17 } },
        toTurn: 6,
        standard: true,
      },
      {
        ...base,
        pair: 1,
        status: { ...status, pair: 1, f2lCase: { ...status.f2lCase, number: 5 } },
        toTurn: 13,
        standard: false,
      },
      {
        ...base,
        pair: 3,
        status: { pair: 3, kind: 'stuck', corner: null, edge: 2 },
        toTurn: 8,
        standard: false,
      },
      {
        ...base,
        pair: 2,
        status: { ...status, pair: 2, f2lCase: { ...status.f2lCase, number: 33 } },
        toTurn: 0,
        standard: false,
      },
    ];
    expect(f2lLine(reviews)).toBe(
      'F2L: green-red 17 (standard), green-orange 5 (own way, 14 turns), blue-red stuck (9 turns), blue-orange 33 (own way, 1 turn)',
    );
  });
});

describe('the cross review', () => {
  const start = applyAlg(SOLVED, "F R U' B L2 D F' R2 U L' B2");
  const shortest = bestCross(start).map(formatFaceTurn);
  const solveOf = (turns: string[]): SavedSolve => ({
    ...withCube,
    resynced: false,
    startFacelets: toFacelets(start),
    turns: turns.map((turn, i) => ({ turn, at: 100 * (i + 1) })),
  });

  it('says "(shortest)" when your cross is the shortest, after the splits and before F2L', () => {
    const lines = solveText(solveOf(shortest), 3).split('\n');
    const n = shortest.length;
    const at = lines.indexOf(`Cross: ${n} turns (shortest)`);
    expect(at).toBe(lines.indexOf('PLL     2.80   (17.50)  15 moves') + 1);
  });

  it('gives the shortest count when yours is longer', () => {
    // A first turn that takes you one turn further from the cross, then the shortest from there.
    const away = TURN_TEXTS.find((t) => crossDistance(applyAlg(start, t)) === shortest.length + 1)!;
    const solve = solveOf([away, ...bestCross(applyAlg(start, away)).map(formatFaceTurn)]);
    expect(crossLine(crossReviewOf(solve)!)).toBe(
      `Cross: ${shortest.length + 2} turns (shortest ${shortest.length})`,
    );
    // Turns that cancel out don't count.
    expect(crossLine(crossReviewOf(solveOf(['R', "R'", ...shortest]))!)).toBe(
      `Cross: ${shortest.length} turns (shortest)`,
    );
  });

  it('has no Cross line for a resynced solve or one with no start stickers', () => {
    for (const s of [
      { ...solveOf(shortest), resynced: true },
      { ...solveOf(shortest), startFacelets: null },
    ]) {
      expect(crossReviewOf(s)).toBeNull();
      expect(solveText(s, 3)).not.toContain('Cross:');
    }
  });
});

describe('subSplitsOf', () => {
  const turns = [CROSS, F2L, OLL, PLL]
    .join(' ')
    .split(' ')
    .map((turn, i) => ({ turn, at: (i + 1) * 90 }));
  const solve: SavedSolve = {
    ...noCube,
    cubeConnected: true,
    startFacelets: toFacelets(applyAlg(SOLVED, SCRAMBLE)),
    turns,
  };

  it('works the pairs and OLL steps out from the saved turns and times', () => {
    expect(subSplitsOf(solve)).toEqual({
      pair1: { at: 90, moves: 0 },
      pair2: { at: 90, moves: 0 },
      pair3: { at: 90, moves: 0 },
      pair4: { at: 360, moves: 3 },
      ollEdges: { at: 360, moves: 0 },
      ollCorners: { at: 990, moves: 7 },
    });
  });

  it('is null when resynced or without a cube', () => {
    expect(subSplitsOf({ ...solve, resynced: true })).toBeNull();
    expect(subSplitsOf(noCube)).toBeNull();
  });
});

describe('importText', () => {
  it('says how many solves were added and how many were here', () => {
    expect(importText(12, 3)).toBe('Added 12 solves. 3 were already here.');
    expect(importText(1, 1)).toBe('Added 1 solve. 1 was already here.');
    expect(importText(2, 0)).toBe('Added 2 solves.');
    expect(importText(0, 15)).toBe('Nothing to add: all 15 solves are already here.');
    expect(importText(0, 1)).toBe('Nothing to add: the 1 solve is already here.');
    expect(importText(0, 0)).toBe('The file has no solves.');
  });
});
