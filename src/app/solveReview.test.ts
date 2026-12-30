import { describe, expect, it } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { bestCross } from '../core/cross';
import { SOLVED, applyTurn, parseFaceTurn, type FaceTurn } from '../core/cube';
import { recognizePairs, takeOutFor } from '../core/f2l';
import {
  D,
  applyTurns,
  casePosition,
  randomCrossDone,
  seededRandom,
  turnsOf,
} from '../core/f2l.fixture';
import { CROSS, F2L, OLL, PLL } from '../core/knownSolve.fixture';
import { LL_FRAMES, invertTurns, withUFirst } from '../core/moves';
import { NO_PENALTY } from '../core/timer';
import { groupMoves } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { makeSolve } from '../data/testSolve.fixture';
import {
  firstOpen,
  lineLabel,
  missingText,
  reviewSteps,
  yourLookMoves,
  type ReviewStep,
} from './solveReview';
import { SolveRecorder } from './solveRecorder';

/** Green in front, yellow up. */
const GREEN = LL_FRAMES[0];
const model = (alg: string) => alg.split(' ').map((turn) => parseFaceTurn(turn)!);
/** What the cube reports for an algorithm of yours with green in front. */
const yours = (alg: string) => turnsOf(alg, GREEN);
const lastLayer = (step: Parameters<typeof algorithmFor>[0], name: string) =>
  yours(algorithmFor(step, name).alg);

/**
 * The saved solve of these turns, one every 100 ms, recorded as the app does it. `from` is the
 * cube at the start; without it, the turns solve the cube.
 */
function record(turns: FaceTurn[], from = applyTurns(SOLVED, invertTurns(turns))): SavedSolve {
  const recorder = new SolveRecorder();
  recorder.start(0, true, from);
  let state = from;
  turns.forEach((turn, i) => {
    state = applyTurn(state, turn);
    recorder.turn({ turn, hostTime: (i + 1) * 100, cubeTime: null, state });
  });
  const timeMs = turns.length * 100;
  const fields = recorder.finish(
    {
      startedAt: 0,
      endedAt: timeMs,
      timeMs,
      inspectionMs: null,
      penalty: NO_PENALTY,
      stoppedBy: 'space',
    },
    state,
  )!;
  return makeSolve(0, fields);
}

/** The last layer with one try at each step: the turns before it are the known cross and pair. */
const START = [...model(CROSS), ...model(F2L)];
const SUNE = model(OLL);
const T_PERM = model(PLL);

const names = (steps: ReviewStep[]) => steps.map((s) => s.name);
const byName = (steps: ReviewStep[], name: string) => steps.find((s) => s.name === name)!;
const wrongMarks = (steps: ReviewStep[]) =>
  steps.flatMap((s) => s.marks.filter((m) => m.wrong).map((m) => `${s.name}: ${m.text}`));
const lineTexts = (step: ReviewStep) =>
  step.lines.map((l) => `${lineLabel(l, true)}: ${l.moves.join(' ')}`);

describe('the steps of a whole solve', () => {
  const steps = reviewSteps(record([...START, ...SUNE, ...T_PERM]));

  it('lists the main steps and their parts with their times', () => {
    expect(steps.map((s) => [s.name, s.main, s.time])).toEqual([
      ['Cross', true, '0.10'],
      ['F2L', true, '0.30'],
      [expect.stringMatching(/^Pair 1, /), false, 'skip'],
      [expect.stringMatching(/^Pair 2, /), false, 'skip'],
      [expect.stringMatching(/^Pair 3, /), false, 'skip'],
      ['Pair 4, green-orange', false, '0.30'],
      ['OLL', true, '0.70'],
      ['Edges', false, 'skip'],
      ['Corners', false, '0.70'],
      ['PLL', true, '1.40'],
    ]);
    expect(wrongMarks(steps)).toEqual([]);
    expect(firstOpen(steps)).toBe(0);
  });

  it('says what each step was', () => {
    expect(steps.map((s) => s.verdict)).toEqual([
      'As short as possible',
      '',
      ...Array(3).fill('Already in when the cross was done'),
      'Same as the standard',
      '',
      'Skipped',
      'Right',
      'Right',
    ]);
    expect(lineTexts(steps[0])).toEqual(['Shortest, 1 move: F2', 'Yours, 1 move: F2']);
    expect(steps[5].about).toBe('Case 1, basic insert');
    expect(lineTexts(steps[5])).toEqual(["Standard, 3 moves: R U R'", "Yours, 3 moves: R U R'"]);
    expect(steps[7].picture).toBeUndefined();
    expect(steps[8].about).toBe('Sune');
    expect(steps[1].parts).toHaveLength(4);
    expect(steps[6]).toMatchObject({
      about: '0.70',
      count: '7 moves',
      parts: [
        { name: 'Edges', time: 'skip', moves: '0 moves' },
        { name: 'Corners', time: '0.70', moves: '7 moves' },
      ],
    });
  });
});

describe('the cross', () => {
  it('counts the extra moves', () => {
    const steps = reviewSteps(
      record([...model('R B'), ...model("B' R'"), ...START, ...SUNE, ...T_PERM]),
    );
    const cross = steps[0];
    expect(cross.marks).toEqual([{ text: expect.stringMatching(/^\d extra moves$/), wrong: true }]);
    expect(cross.verdict).toBe(cross.marks[0].text);
    expect(firstOpen(steps)).toBe(0);
  });

  it('is skipped when it was done at the start, and "Not finished" when you stopped before it', () => {
    const [skipped] = reviewSteps(record([...model(F2L), ...SUNE, ...T_PERM]));
    expect(skipped).toMatchObject({ time: 'skip', verdict: 'Skipped', lines: [] });
    const start = applyTurns(SOLVED, model("F R U' B L2 D F' R2 U L' B2"));
    const stopped = reviewSteps(record(bestCross(start).slice(0, 1), start));
    expect(stopped.map((s) => [s.name, s.time, s.verdict])).toEqual([
      ['Cross', '—', 'Not finished'],
      ['F2L', '—', 'Not reached'],
      ['OLL', '—', 'Not reached'],
      ['PLL', '—', 'Not reached'],
    ]);
    expect(wrongMarks(stopped)).toEqual(['Cross: Not finished']);
  });
});

describe('the pairs', () => {
  const pairOf = (start: ReturnType<typeof casePosition>, turns: FaceTurn[]) =>
    reviewSteps(record(turns, start))
      .filter((s) => s.name.startsWith('Pair'))
      .at(-1)!;
  const start = casePosition(0, 1, 0);
  const status = recognizePairs(start)![0];
  if (status.kind !== 'case') throw new Error('not a case');
  const standard = turnsOf(withUFirst(status.pre, status.alg), status.frame);

  it('marks extra moves', () => {
    const longer = [standard[0], ...invertTurns([standard[0]]), ...standard];
    // One turn made and undone is one move more: your first turn and it are the same face.
    const u: FaceTurn = { face: 'U', amount: 1 };
    const step = pairOf(start, [u, ...invertTurns([u]), ...standard]);
    expect(step.marks).toEqual([{ text: '1 extra move', wrong: true }]);
    expect(step.verdict).toBe('Your way takes 1 extra move');
    expect(pairOf(start, longer).verdict).toBe('Same as the standard');
  });

  it("case 9 with U' first, done without the U' d, is the standard with a move less", () => {
    const nine = [0, 1, 2, 3]
      .map((a) => casePosition(0, 9, a))
      .find((s) => {
        const p = recognizePairs(s)![0];
        return p.kind === 'case' && p.pre === 3;
      })!;
    const p = recognizePairs(nine)![0];
    if (p.kind !== 'case') throw new Error('not a case');
    const step = pairOf(nine, [...D(p.pre), ...turnsOf(p.alg, p.frame)].slice(2));
    expect(step.lines.map((l) => lineLabel(l, true))).toEqual([
      'Standard, 8 moves',
      'Yours, 7 moves',
    ]);
    expect(step.verdict).toBe('Same as the standard');
    expect(step.marks).toEqual([]);
  });

  it('shows how to take a stuck pair out, in two or three lines, and then yours', () => {
    const random = seededRandom(61);
    const seen = new Set<number>();
    for (let i = 0; i < 20000 && seen.size < 2; i++) {
      const from = randomCrossDone(random);
      const stuck = recognizePairs(from)!.find((p) => p.kind === 'stuck');
      const out = stuck && takeOutFor(from, stuck.pair)!;
      if (!out || seen.has(out.inserts.length)) continue;
      const turns = [...out.inserts, out.status].flatMap((a) =>
        turnsOf(withUFirst(a.pre, a.alg), a.frame),
      );
      const steps = reviewSteps(record(turns, from));
      const step = steps.find((s) => s.marks.some((m) => m.text === 'Stuck'));
      if (!step || step.verdict !== 'Same as the standard') continue;
      seen.add(out.inserts.length);
      expect(step.marks).toEqual([{ text: 'Stuck', wrong: false }]);
      expect(step.about).toMatch(/^Was stuck: the (corner|edge)/);
      const pieces = out.inserts.length === 1 ? ['it'] : ['the first piece', 'the second piece'];
      const labels = step.lines.map((l) => lineLabel(l, true));
      pieces.forEach((piece, n) => {
        expect(labels[n]).toMatch(
          new RegExp(`^Standard: take ${piece} out, [34] moves, (red|green|blue|orange) in front$`),
        );
      });
      expect(labels.at(-2)).toMatch(/^Standard: then case \d+, \d+ moves, \w+ in front$/);
      expect(labels.at(-1)).toMatch(/^Yours, .* in front$/);
      expect(step.picture!.frame).toBe(out.inserts[0].frame);
      expect(step.picture!.state).toEqual(from);
    }
    expect(seen).toEqual(new Set([1, 2]));
  });
});

describe('a solve ended with "My cube is solved"', () => {
  it('does not mark the steps the app lost track of', () => {
    const solve = record([...START, ...SUNE, ...T_PERM]);
    const splits = { ...solve.splits!, oll: null, pll: null };
    const lost: SavedSolve = { ...solve, resynced: true, stoppedBy: 'cube', splits, lastLayer: [] };
    const steps = reviewSteps(lost);
    expect(wrongMarks(steps)).toEqual([]);
    expect(steps.slice(-2).map((s) => s.verdict)).toEqual(
      Array(2).fill('Not known, a turn was missed'),
    );
    // Stopped by hand it is not finished.
    expect(wrongMarks(reviewSteps({ ...lost, stoppedBy: 'space' }))).toEqual(['OLL: Not finished']);
  });
});

describe('the last layer', () => {
  const look = (solve: SavedSolve, n = 0) => yourLookMoves(solve, solve.lastLayer![n]);

  it('writes a followed look as the algorithm, after your own first U turn', () => {
    const solve = record([...D(3), ...lastLayer('pll', 'Ua')]);
    expect(solve.lastLayer).toMatchObject([{ name: 'Ua', followed: true, wrongTurns: 0 }]);
    expect(look(solve)).toEqual({
      moves: ["U'", 'M2', 'U', 'M', 'U2', "M'", 'U', 'M2'],
      asStandard: true,
    });
    const [pll] = reviewSteps(solve).slice(-1);
    expect(lineTexts(pll)).toEqual([
      "Standard, 8 moves: U' M2 U M U2 M' U M2",
      "Yours, 8 moves: U' M2 U M U2 M' U M2",
    ]);
    expect(pll).toMatchObject({ verdict: 'Right', about: 'Ua' });
    expect(pll.movesNote).toBeUndefined();
    // Without detailed mode only the algorithm, without its number of moves.
    expect(pll.lines.map((l) => [lineLabel(l, false), l.yours ?? false])).toEqual([
      ['Standard', false],
      ['Yours', true],
    ]);
  });

  it('writes the turns of a followed look when you went back and forth in it', () => {
    // Started from the back, undone to the start, and only then the U turn.
    const turns = [...yours("L L'"), ...D(2), ...lastLayer('oll-corners', 'Sune'), ...T_PERM];
    const solve = record(turns);
    expect(solve.lastLayer![0]).toMatchObject({ name: 'Sune', followed: true, wrongTurns: 0 });
    const moves = look(solve)!.moves.join(' ');
    expect(moves).toContain('U2');
    expect(moves).not.toBe("R U R' U R U2 R'");
    expect(look(solve)!.asStandard).toBe(false);
  });

  it('is not finished without the last U turn', () => {
    const solve = record([...SUNE, ...T_PERM, ...D(1)]);
    const stopped: SavedSolve = {
      ...solve,
      stoppedBy: 'space',
      turns: solve.turns.slice(0, -1),
      splits: { ...solve.splits!, pll: null },
    };
    expect(stopped.lastLayer![1]).toMatchObject({ step: 'pll', followed: true });
    const steps = reviewSteps(stopped);
    expect(steps.at(-1)).toMatchObject({ name: 'PLL', verdict: 'Not finished' });
    expect(wrongMarks(steps)).toEqual(['PLL: Not finished']);
  });

  it('writes the turns of a look with a wrong turn, and marks it', () => {
    const [first, ...rest] = lastLayer('oll-corners', 'Sune');
    const wrong = yours("F F'");
    const solve = record([first, ...wrong, ...rest, ...T_PERM]);
    expect(look(solve)).toEqual({
      moves: ['R', "(F F')", 'U', "R'", 'U', 'R', 'U2', "R'"],
      asStandard: false,
    });
    const steps = reviewSteps(solve);
    expect(byName(steps, 'Corners')).toMatchObject({
      verdict: '1 wrong turn',
      movesNote: 'Slices and wide turns are written as the faces that turned.',
    });
    expect(wrongMarks(steps)).toEqual(['Corners: 1 wrong turn']);
    expect(steps[firstOpen(steps)].name).toBe('Corners');
  });

  it('a slice with a wrong turn is written as the faces that turned', () => {
    const [a, b, ...rest] = lastLayer('pll', 'Ua');
    const solve = record([a, b, ...yours("F F'"), ...rest]);
    const moves = look(solve)!.moves;
    expect(moves.slice(0, 3)).toEqual(['R2', 'L2', "(F F')"]);
    expect(moves.join(' ')).not.toContain('M');
  });

  it('calls another algorithm for the case your own way, and does not mark it', () => {
    // Antisune from the left: the app shows R U2 R' U' R U' R'.
    const solve = record([...yours("L' U' L U' L' U2 L"), ...T_PERM]);
    const [first] = solve.lastLayer!;
    expect(first).toMatchObject({ followed: false, wrongTurns: 1 });
    expect(first.endTurn).toBe(6);
    const steps = reviewSteps(solve);
    expect(byName(steps, 'Corners')).toMatchObject({ verdict: 'Your own way', marks: [] });
    expect(byName(steps, 'Corners').lines[1].count).toBe('7 moves');
  });

  it('counts the wrong turns before you went your own way, and marks them', () => {
    const wrong = yours("B B'");
    const solve = record([...wrong, ...yours("L' U' L U' L' U2 L"), ...T_PERM]);
    expect(solve.lastLayer![0]).toMatchObject({ followed: false, wrongTurns: 2 });
    expect(byName(reviewSteps(solve), 'Corners')).toMatchObject({
      verdict: 'Your own way, after 1 wrong turn',
      marks: [{ text: '1 wrong turn', wrong: true }],
    });
  });

  it('gives every try its own row: the first is not finished, the second has the time', () => {
    // The algorithm of the H case on another case: F2L stays, and there is still a case to do.
    const other = lastLayer('oll-corners', 'H');
    const solve = record([...other, ...SUNE, ...T_PERM]);
    expect(solve.lastLayer).toMatchObject([
      { step: 'oll-corners', endTurn: null },
      { step: 'oll-corners', name: 'Sune', startTurn: other.length - 1, followed: true },
      { step: 'pll' },
    ]);
    const steps = reviewSteps(solve);
    const corners = steps.filter((s) => s.name === 'Corners');
    expect(corners.map((s) => s.marks.map((m) => m.text))).toEqual([['Not finished'], []]);
    expect(corners.map((s) => s.time)).toEqual(['', expect.stringMatching(/^\d\.\d\d$/)]);
    expect(corners[0].verdict).toMatch(/^Not finished/);
    // It ends where the next try starts.
    expect(corners[0].lines[1].moves).toHaveLength(groupMoves(other).length);
    expect(steps[firstOpen(steps)]).toBe(corners[0]);
  });

  it('a step you stopped in is not finished, and OLL itself is then not marked too', () => {
    const start = applyTurns(SOLVED, invertTurns([...SUNE, ...T_PERM]));
    const steps = reviewSteps(record(SUNE.slice(0, 3), start));
    expect(wrongMarks(steps)).toEqual(['Corners: Not finished']);
    expect(byName(steps, 'Corners').lines[1].count).toBe('3 moves');
    expect(byName(steps, 'PLL')).toMatchObject({ time: '—', verdict: 'Not reached' });
  });

  it('says skipped, also with only a last U turn', () => {
    const last = (solve: SavedSolve) => reviewSteps(solve).at(-1)!;
    expect(last(record([...START, ...SUNE]))).toMatchObject({ time: 'skip', verdict: 'Skipped' });
    const withU = last(record([...START, ...SUNE, ...D(3)]));
    expect(withU).toMatchObject({ time: '0.10', verdict: "Skipped, last turn U'", lines: [] });
    expect(withU.picture).toBeUndefined();
  });
});

describe('solves with something missing', () => {
  const solve = record([...START, ...SUNE, ...T_PERM]);

  it('without a cube there are no steps', () => {
    const noCube = { ...solve, splits: null, turns: [], startFacelets: null, lastLayer: null };
    expect(reviewSteps(noCube)).toEqual([]);
    expect(missingText(noCube)).toBe('No cube: total time only');
    expect(missingText(solve)).toBeNull();
  });

  it('a resynced solve shows its stages and cases, and says why the rest is missing', () => {
    const resynced = { ...solve, resynced: true };
    expect(missingText(resynced)).toMatch(/^Resynced: splits may be off/);
    const steps = reviewSteps(resynced);
    expect(names(steps)).toEqual(['Cross', 'F2L', 'OLL', 'Corners', 'PLL']);
    expect(byName(steps, 'Corners').lines).toHaveLength(1);
    expect(byName(steps, 'PLL').time).toBe('1.40');
  });

  it('a solve from before the cases were saved says so', () => {
    const { lastLayer: _, ...old } = solve;
    const steps = reviewSteps({ ...old, format: 1 });
    expect(names(steps).slice(-3)).toEqual(['Edges', 'Corners', 'PLL']);
    expect(byName(steps, 'Corners').time).toBe('0.70');
    for (const name of ['Corners', 'PLL']) {
      expect(byName(steps, name).verdict).toMatch(/^The case is not known: this solve is from/);
    }
  });
});
