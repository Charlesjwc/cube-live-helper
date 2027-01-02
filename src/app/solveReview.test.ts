import { describe, expect, it } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { bestCross } from '../core/cross';
import { SOLVED, parseFaceTurn, type FaceTurn } from '../core/cube';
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
import { groupMoves } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { firstOpen, missingText, reviewSteps } from './solveReview';
import { yourLookMoves } from './reviewLastLayer';
import type { ReviewStep } from './reviewMain';
import { stepTries } from './solveTries';
import { record } from './recordSolve.fixture';
import { turnsText } from './words';

/** Green in front, yellow up. */
const GREEN = LL_FRAMES[0];
const model = (alg: string) => alg.split(' ').map((turn) => parseFaceTurn(turn)!);
/** What the cube reports for an algorithm of yours with green in front. */
const yours = (alg: string) => turnsOf(alg, GREEN);
const lastLayer = (step: Parameters<typeof algorithmFor>[0], name: string) =>
  yours(algorithmFor(step, name).alg);

/** The last layer with one try at each step: the turns before it are the known cross and pair. */
const START = [...model(CROSS), ...model(F2L)];
const SUNE = model(OLL);
const T_PERM = model(PLL);

const names = (steps: ReviewStep[]) => steps.map((s) => s.name);
const byName = (steps: ReviewStep[], name: string) => steps.find((s) => s.name === name)!;
const wrongMarks = (steps: ReviewStep[]) =>
  steps.flatMap((s) => s.marks.filter((m) => m.wrong).map((m) => `${s.name}: ${m.text}`));
const lineTexts = (step: ReviewStep) => step.lines.map((l) => `${l.label}: ${l.moves.join(' ')}`);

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
    expect(lineTexts(steps[0])).toEqual(['Shortest, 1 turn: F2', 'Yours, 1 turn: F2']);
    expect(steps[5].about).toBe('Case 1, basic insert');
    expect(lineTexts(steps[5])).toEqual(["Standard, 3 turns: R U R'", "Yours, 3 turns: R U R'"]);
    expect(steps[7].picture).toBeUndefined();
    expect(steps[8].about).toBe('Sune');
    expect(steps[1].parts).toHaveLength(4);
    expect(steps[6]).toMatchObject({
      about: '0.70, 7 turns',
      parts: [
        { name: 'Edges', time: 'skip', moves: '0 turns' },
        { name: 'Corners', time: '0.70', moves: '7 turns' },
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
    expect(cross.marks).toEqual([{ text: expect.stringMatching(/^\d extra turns$/), wrong: true }]);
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
    expect(step.marks).toEqual([{ text: '1 extra turn', wrong: true }]);
    expect(step.verdict).toBe('Your way takes 1 extra turn');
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
    expect(step.lines.map((l) => l.label)).toEqual(['Standard, 8 turns', 'Yours, 7 turns']);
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
      const labels = step.lines.map((l) => l.label);
      pieces.forEach((piece, n) => {
        expect(labels[n]).toMatch(
          new RegExp(`^Standard: take ${piece} out, [34] turns, (red|green|blue|orange) in front$`),
        );
      });
      expect(labels.at(-2)).toMatch(/^Standard: then case \d+, \d+ turns, \w+ in front$/);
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
  const look = (solve: SavedSolve, n = 0) =>
    yourLookMoves(solve, stepTries(solve).flatMap((t) => t.looks)[n]);

  it('writes a followed look as the algorithm, after your own first U turn', () => {
    const solve = record([...D(3), ...lastLayer('pll', 'Ua')]);
    expect(solve.lastLayer).toMatchObject([{ name: 'Ua', followed: true, wrongTurns: 0 }]);
    expect(look(solve)).toMatchObject({
      moves: ["U'", 'M2', 'U', 'M', 'U2', "M'", 'U', 'M2'],
      asStandard: true,
    });
    const [pll] = reviewSteps(solve).slice(-1);
    expect(lineTexts(pll)).toEqual([
      "Standard, 8 turns: U' M2 U M U2 M' U M2",
      "Yours, 8 turns: U' M2 U M U2 M' U M2",
    ]);
    expect(pll).toMatchObject({ verdict: 'Right', about: 'Ua' });
    expect(pll.note).toBeUndefined();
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
    expect(look(solve)).toMatchObject({
      moves: ['R', "(F F')", 'U', "R'", 'U', 'R', 'U2', "R'"],
      asStandard: false,
    });
    const steps = reviewSteps(solve);
    expect(byName(steps, 'Corners')).toMatchObject({
      verdict: '1 wrong turn',
      note: 'Slices and wide turns are written as the faces that turned.',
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
    expect(byName(steps, 'Corners').lines[1].label).toBe('Yours, 7 turns');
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

  it('gives every case its own row: the first turned into the second, which has the time', () => {
    // The algorithm of the H case on another case: F2L stays, and there is still a case to do.
    const other = lastLayer('oll-corners', 'H');
    const solve = record([...other, ...SUNE, ...T_PERM]);
    expect(solve.lastLayer).toMatchObject([
      { step: 'oll-corners', endTurn: null },
      { step: 'oll-corners', name: 'Sune', startTurn: other.length - 1, followed: true },
      { step: 'pll' },
    ]);
    const steps = reviewSteps(solve);
    const corners = steps.filter((s) => s.row === 'Corners');
    expect(corners.map((s) => s.name)).toEqual(['Corners, first case', 'Corners, second case']);
    expect(wrongMarks(steps)).toEqual([]);
    expect(corners.map((s) => s.time)).toEqual(['', expect.stringMatching(/^\d\.\d\d$/)]);
    expect(corners[0].verdict).toBe('Then the case was Sune');
    // It ends where the next case starts.
    expect(corners[0].lines[1].moves).toHaveLength(groupMoves(other).length);
  });

  it('has one main step for a PLL in which one case turned into another', () => {
    const steps = reviewSteps(record([...SUNE, ...lastLayer('pll', 'Ja'), ...T_PERM]));
    const [main, first, second] = steps.slice(-3);
    expect(main).toMatchObject({ name: 'PLL', main: true, marks: [] });
    expect(main.verdict).toMatch(/^[^,]+, then T$/);
    expect(main.about).toBe(`${main.time}, ${turnsText(lastLayer('pll', 'Ja').length + 14)}`);
    expect(first).toMatchObject({ name: 'First case', title: 'PLL, first case', main: false });
    expect(first).toMatchObject({ time: '', marks: [], verdict: 'Then the case was T' });
    expect(second).toMatchObject({ name: 'Second case', about: 'T', time: '', verdict: 'Right' });
  });

  it('a step you stopped in is not finished, and OLL itself is then not marked too', () => {
    const start = applyTurns(SOLVED, invertTurns([...SUNE, ...T_PERM]));
    const steps = reviewSteps(record(SUNE.slice(0, 3), start));
    expect(wrongMarks(steps)).toEqual(['Corners: Not finished']);
    expect(byName(steps, 'Corners').lines[1].label).toBe('Yours, 3 turns');
    expect(byName(steps, 'PLL')).toMatchObject({ time: '—', verdict: 'Not reached' });
  });

  it('says skipped, also with only a last U turn', () => {
    const last = (solve: SavedSolve) => reviewSteps(solve).at(-1)!;
    expect(last(record([...START, ...SUNE]))).toMatchObject({ time: 'skip', verdict: 'Skipped' });
    const withU = last(record([...START, ...SUNE, ...D(3)]));
    expect(withU).toMatchObject({ time: 'skip', verdict: "Skipped, then U', 0.10", lines: [] });
    expect(withU.picture).toBeUndefined();
    // Two quarter turns are one turn.
    expect(last(record([...START, ...SUNE, ...D(1), ...D(1)])).verdict).toBe(
      'Skipped, then U2, 0.20',
    );
  });

  it('says only the time after a PLL skip without a turn', () => {
    const solve = record([...START, ...SUNE]);
    const { oll } = solve.splits!;
    const later = { ...solve, splits: { ...solve.splits!, pll: { at: oll!.at + 800, moves: 0 } } };
    expect(reviewSteps(later).at(-1)).toMatchObject({ time: 'skip', verdict: 'Skipped, 0.80' });
  });

  it('shows the time of a last U turn after a resync, because turns are missing', () => {
    const solve = { ...record([...START, ...SUNE, ...D(1)]), resynced: true };
    expect(reviewSteps(solve).at(-1)).toMatchObject({ time: '0.10', caseName: 'Not known' });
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
