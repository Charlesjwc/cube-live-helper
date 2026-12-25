import { describe, expect, it } from 'vitest';
import { NO_PENALTY } from '../core/timer';
import type { SavedLook, SavedSolve } from '../data/solve';
import {
  FACES,
  SOLVED,
  applyAlg,
  applyTurn,
  formatFaceTurn,
  fromFacelets,
  parseFaceTurn,
  toFacelets,
  type CubeState,
  type FaceTurn,
} from '../core/cube';
import { LL_FRAMES, invertTurns } from '../core/moves';
import { f2lDone, pairsDone, stagesDone } from '../core/stages';
import { computeSplits, groupMoves, statesAfter } from '../core/timing';
import { recognizePairs, pairFrame, suggestPair, takeOut, type PairStatus } from '../core/f2l';
import type { PairReview } from '../core/f2lReview';
import { D, applyTurns, casePosition, seededRandom, turnsOf } from '../core/f2l.fixture';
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
  moveText,
  subSplitsOf,
  yourCrossMoves,
  yourPairLine,
  yourPairMoves,
  standardText,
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

  it('matches the examples agreed with Charles', () => {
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

/** The main splits of a saved solve, worked out again from its turns. */
function splitsOf(solve: SavedSolve) {
  const start = fromFacelets(solve.startFacelets!)!;
  const turns = solve.turns.map((t) => parseFaceTurn(t.turn)!);
  const states = statesAfter(start, turns);
  return computeSplits({
    startDone: stagesDone(start),
    turns: turns.map((turn, i) => ({ turn, done: stagesDone(states[i]) })),
    times: solve.turns.map((t) => t.at),
  });
}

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
    expect(lines[lines.length - 2]).toBe(
      'F2L: green-orange already in, blue-orange already in, blue-red already in, green-red 1 (standard)',
    );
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
    expect(f2lReviews(f2lSolve)).toHaveLength(4);
  });

  it('writes standard, own way, stuck and went in earlier pairs', () => {
    const base = {
      solvedBefore: [],
      fromTurn: 0,
      joined: false,
      standardMoves: null,
      shorter: null,
      hadChoice: true,
    };
    const numbered = (pair: number, number: number) => ({
      ...status,
      pair,
      f2lCase: { ...status.f2lCase, number },
    });
    // 14 turns, never the same face twice in a row: turn n ends move n + 1.
    const solve: SavedSolve = {
      ...f2lSolve,
      turns: Array.from({ length: 14 }, (_, i) => ({ turn: i % 2 ? 'R' : 'F', at: i })),
    };
    const reviews: PairReview[] = [
      { ...base, pair: 0, status: numbered(0, 17), standardMoves: 7, toTurn: 6, standard: true },
      { ...base, pair: 1, status: numbered(1, 5), standardMoves: 7, toTurn: 13, standard: false },
      {
        ...base,

        pair: 3,
        status: { pair: 3, kind: 'stuck', corner: null, edge: 2 },
        toTurn: 8,
        standard: false,
      },
      { ...base, pair: 2, status: numbered(2, 33), standardMoves: 8, toTurn: 0, standard: false },
      {
        ...base,

        pair: 2,
        status: { pair: 2, kind: 'solved' },
        toTurn: 0,
        standard: false,
      },
    ];
    expect(f2lLine(solve, reviews)).toBe(
      'F2L: green-red 17 (standard), green-orange 5 (own way, 14 moves, standard 7), ' +
        'blue-red stuck (9 moves), blue-orange 33 (own way, 1 move, standard 8), ' +
        'blue-orange went in earlier (1 move)',
    );
  });
});

it('the F2L line names a pair that went in together with the one before', () => {
  // R' puts two pairs in on one turn; the other two were home with the cross.
  const turns = turnsOf("R' U' R2 U' R'", pairFrame(0));
  const solve: SavedSolve = {
    ...withCube,
    resynced: false,
    startFacelets: toFacelets(applyTurns(SOLVED, invertTurns(turns))),
    turns: turns.map((turn, i) => ({ turn: formatFaceTurn(turn), at: 100 * (i + 1) })),
  };
  const line = f2lLine(solve, f2lReviews(solve)!);
  expect(line.match(/already in/g)).toHaveLength(2);
  expect(line.endsWith(' together with the pair before')).toBe(true);
});

describe("a pair's own line and the standard algorithm", () => {
  type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
  const caseOf = (number: number, a: number) => {
    const start = casePosition(0, number, a);
    return { start, status: recognizePairs(start)![0] as CaseStatus };
  };
  const solveOf = (start: CubeState, turns: FaceTurn[]): SavedSolve => ({
    ...withCube,
    resynced: false,
    startFacelets: toFacelets(start),
    turns: turns.map((turn, i) => ({ turn: formatFaceTurn(turn), at: 100 * (i + 1) })),
  });
  /** The review of the pair that went in last. */
  const lastLine = (solve: SavedSolve) => {
    const review = f2lReviews(solve)!.at(-1)!;
    return { review, line: yourPairLine(solve, review) };
  };

  it("case 9 with U' first, done without the U' d, is as short as the standard", () => {
    const { start, status } = [0, 1, 2, 3]
      .map((a) => caseOf(9, a))
      .find((c) => c.status.pre === 3)!;
    expect(standardText(status)).toMatch(/^\(U' d\) /);
    const shown = [...D(status.pre), ...turnsOf(status.alg, status.frame)];
    const { review, line } = lastLine(solveOf(start, shown.slice(2)));
    expect(review.standard).toBe(true);
    expect(line).toMatch(/^Yours \(7\): .* · as short as the standard$/);
    expect(review.standardMoves).toBe(8);
  });

  it('writes as many moves as the standard count, for every case and U turn first', () => {
    for (let number = 1; number <= 41; number++) {
      for (let a = 0; a < 4; a++) {
        const { status } = caseOf(number, a);
        const written = standardText(status)
          .replace(/\([^)]*\)/g, 'one')
          .split(' ')
          .filter((token) => !/^[xyz]/.test(token));
        const turns = [...D(status.pre), ...turnsOf(status.alg, status.frame)];
        expect(written, `case ${number}`).toHaveLength(groupMoves(turns).length);
      }
    }
  });

  it('says shorter only when yours is lower and not the standard, and names a joined move', () => {
    const { start, status } = caseOf(1, 0);
    const solve = solveOf(start, [...D(status.pre), ...turnsOf(status.alg, status.frame)]);
    const { review, line } = lastLine(solve);
    const list = line.slice(line.indexOf(':'), line.indexOf(' ·'));
    const n = yourPairMoves(solve, review).length;
    const own = { ...review, standard: false };
    expect(yourPairLine(solve, { ...own, standardMoves: n + 1 })).toBe(
      `Yours (${n})${list} · shorter than the standard`,
    );
    expect(yourPairLine(solve, { ...own, standardMoves: n - 1 })).toBe(`Yours (${n})${list}`);
    expect(yourPairLine(solve, { ...own, standardMoves: null })).toBe(`Yours (${n})${list}`);
    expect(yourPairLine(solve, { ...review, joined: true })).toBe(
      `Yours (${n - 1}, plus 1 joined to the pair before)${list} · as short as the standard`,
    );
  });
});

describe('moveText', () => {
  const move = (text: string) => text.split(' ').map((t) => parseFaceTurn(t)!);
  it('adds the turns of a move up, or puts them in brackets when they cancel out', () => {
    // Our D is your U, and our L your R, with green in front.
    expect(moveText(move('L L'), LL_FRAMES[0])).toBe('R2');
    expect(moveText(move('D D2'), LL_FRAMES[0])).toBe("U'");
    expect(moveText(move("F F'"), LL_FRAMES[0])).toBe("(F F')");
    expect(moveText(move('F2 F2'), LL_FRAMES[0])).toBe('(F2 F2)');
    expect(moveText(move("F'"), LL_FRAMES[0])).toBe("F'");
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
    const at = lines.indexOf(`Cross: ${n} moves (shortest)`);
    expect(at).toBe(lines.indexOf('PLL     2.80   (17.50)  15 moves') + 1);
  });

  it('gives the shortest count when yours is longer', () => {
    // A first turn that takes you one turn further from the cross, then the shortest from there.
    const away = TURN_TEXTS.find((t) => crossDistance(applyAlg(start, t)) === shortest.length + 1)!;
    const solve = solveOf([away, ...bestCross(applyAlg(start, away)).map(formatFaceTurn)]);
    const line = (x: SavedSolve) => crossLine(yourCrossMoves(x).length, shortest.length);
    expect(line(solve)).toBe(`Cross: ${shortest.length + 2} moves (shortest ${shortest.length})`);
    expect(solveText(solve, 3)).toContain(line(solve));
    // Undone turns count as the one move they are in the splits table.
    const undone = solveOf(['R', "R'", ...shortest]);
    expect(line(undone)).toBe(`Cross: ${shortest.length + 1} moves (shortest ${shortest.length})`);
  });

  it('lists the moves it counts, undone turns in brackets', () => {
    const turns = turnsOf("D' R F F' R F R U' L2", LL_FRAMES[0]);
    const from = applyTurns(SOLVED, invertTurns(turns));
    const solve: SavedSolve = {
      ...solveOf(turns.map(formatFaceTurn)),
      startFacelets: toFacelets(from),
    };
    expect(yourCrossMoves(solve)).toEqual(["D'", 'R', "(F F')", 'R', 'F', 'R', "U'", 'L2']);
    expect(splitsOf(solve).cross!.moves).toBe(8);
    const { shortest: best } = crossReviewOf(solve)!;
    expect(best.length).toBeLessThan(8);
    expect(crossLine(8, best.length)).toBe(`Cross: 8 moves (shortest ${best.length})`);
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

describe('whole guided solves with undone turns', () => {
  const random = seededRandom(500);
  const pick = (n: number) => Math.floor(random() * n);
  const anyTurn = (): FaceTurn => ({ face: FACES[pick(6)], amount: (1 + pick(3)) as 1 | 2 | 3 });

  /**
   * The turns with, now and then, a turn that is made and then undone. `before` turns were made
   * already; the indexes of the extra ones are added to `undone`.
   */
  const withUndone = (turns: FaceTurn[], before: number, undone: number[]) => {
    const out: FaceTurn[] = [];
    for (const turn of turns) {
      if (random() <= 0.15) {
        const extra = anyTurn();
        undone.push(before + out.length, before + out.length + 1);
        out.push(extra, ...invertTurns([extra]));
      }
      out.push(turn);
    }
    return out;
  };

  /** The cross and F2L as the helper shows them; null when a pair is home with the cross. */
  function guidedSolve(): { solve: SavedSolve; undone: number[] } | null {
    const undone: number[] = [];
    const start = applyTurns(SOLVED, Array.from({ length: 25 }, anyTurn));
    const turns = withUndone(bestCross(start), 0, undone);
    let state = applyTurns(start, turns);
    if (statesAfter(start, turns).some((s) => pairsDone(s) > 0)) return null;
    while (!f2lDone(state)) {
      const pairs = recognizePairs(state)!;
      const pair = suggestPair(pairs);
      const shown = pair === null ? takeOut(state, pairs)! : pairs[pair];
      if (!('alg' in shown)) throw new Error('nothing shown');
      const alg = [...D(shown.pre), ...turnsOf(shown.alg, shown.frame)];
      const step = withUndone(alg, turns.length, undone);
      turns.push(...step);
      state = step.reduce(applyTurn, state);
    }
    const solve: SavedSolve = {
      ...withCube,
      resynced: false,
      startFacelets: toFacelets(start),
      turns: turns.map((turn, i) => ({ turn: formatFaceTurn(turn), at: 100 * (i + 1) })),
    };
    return { solve, undone };
  }

  it('lists four pairs, and every count equals its row of the splits table', () => {
    let joined = 0;
    let exact = 0;
    for (let n = 0; n < 300;) {
      const guided = guidedSolve();
      if (!guided) continue;
      const { solve, undone } = guided;
      n++;
      const sub = subSplitsOf(solve)!;
      expect(yourCrossMoves(solve)).toHaveLength(splitsOf(solve).cross!.moves);
      const reviews = f2lReviews(solve)!;
      expect(new Set(reviews.map((r) => r.pair)).size).toBe(4);
      const rows = [sub.pair1, sub.pair2, sub.pair3, sub.pair4].map((row) => row!.moves);
      reviews.forEach((r, i) => {
        const moves = yourPairMoves(solve, r).length;
        expect(moves - (r.joined ? 1 : 0), `solve ${n}, pair ${i + 1}`).toBe(rows[i]);
        if (r.joined) joined++;
        const line = yourPairLine(solve, r);
        if (r.standard) expect(line).not.toContain('shorter than');
        if (r.standard && !undone.some((at) => at >= r.fromTurn && at <= r.toTurn)) {
          exact++;
          expect(line.endsWith(' · as short as the standard'), line).toBe(true);
        }
      });
    }
    // Make sure the random solves had enough of both.
    expect(joined).toBeGreaterThan(10);
    expect(exact).toBeGreaterThan(100);
  });
});
