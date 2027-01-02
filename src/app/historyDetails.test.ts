import { describe, expect, it } from 'vitest';
import { algorithmFor } from '../core/algorithms';
import { SOLVED, parseFaceTurn } from '../core/cube';
import { recognizePairs, takeOutFor } from '../core/f2l';
import { D, applyTurns, randomCrossDone, seededRandom, turnsOf } from '../core/f2l.fixture';
import { CROSS, F2L, OLL, PLL } from '../core/knownSolve.fixture';
import { LL_FRAMES, invertTurns, withUFirst } from '../core/moves';
import type { SavedSolve } from '../data/solve';
import { meanDetails, solveDetails, type DetailBlock } from './historyDetails';
import { record } from './recordSolve.fixture';

const model = (alg: string) => alg.split(' ').map((turn) => parseFaceTurn(turn)!);
const [CROSS_TURNS, PAIR, SUNE, T_PERM] = [CROSS, F2L, OLL, PLL].map(model);
const START = [...CROSS_TURNS, ...PAIR];
const lastLayer = (step: Parameters<typeof algorithmFor>[0], name: string) =>
  turnsOf(algorithmFor(step, name).alg, LL_FRAMES[0]);

/** "F2L, 3 turns" and then "Pair 4 | Case 1 | 0.30"; what is wrong is between stars. */
const texts = (blocks: DetailBlock[]) =>
  blocks.map(({ name, turns, rows }) => [
    `${name}, ${turns}`,
    ...rows.map((row) => {
      const words = row.words.map(({ text, wrong }) => (wrong ? `*${text}*` : text));
      return [row.name, words.join(', '), row.time].join(' | ');
    }),
  ]);
const stage = (solve: SavedSolve, n: number) => texts(solveDetails(solve))[n];

describe('the details of a solve', () => {
  const solve = record([...START, ...SUNE, ...T_PERM]);

  it('has the turns of each step, and the case and time of its parts', () => {
    expect(texts(solveDetails(solve))).toEqual([
      ['Cross, 1 turn', 'Shortest | 1 turn | '],
      [
        'F2L, 3 turns',
        'Pair 1 | Skip | ',
        'Pair 2 | Skip | ',
        'Pair 3 | Skip | ',
        'Pair 4 | Case 1 | 0.30',
      ],
      ['OLL, 7 turns', 'Edges | Skip | ', 'Corners | Sune | 0.70'],
      ['PLL, 14 turns', 'Case | T | '],
    ]);
  });

  it('marks what went wrong after the case', () => {
    const wrong = [SUNE[0], ...turnsOf("F F'", LL_FRAMES[0]), ...SUNE.slice(1)];
    const slip = [...model('U'), ...model("U'")];
    const marked = record([...CROSS_TURNS, ...slip, ...PAIR, ...wrong, ...T_PERM]);
    expect(stage(marked, 1).at(-1)).toBe('Pair 4 | *Case 1*, *1 extra turn* | 0.50');
    expect(stage(marked, 2).at(-1)).toBe('Corners | *Sune*, *1 wrong turn* | 0.90');
  });

  it('shows both cases when one turned into another', () => {
    const twice = record([...START, ...lastLayer('oll-corners', 'H'), ...SUNE, ...T_PERM]);
    expect(stage(twice, 2)).toHaveLength(3);
    expect(stage(twice, 2)[2]).toBe('Corners | L (bowtie), then Sune | 1.80');
    const pll = record([...START, ...SUNE, ...lastLayer('pll', 'Ja'), ...T_PERM]);
    expect(stage(pll, 3)[1]).toMatch(/^Case \| [^,|*]+, then T \| $/);
  });

  it('takes an algorithm after the OLL that was undone for a part of the PLL', () => {
    // A wrong algorithm after the OLL, and that undone.
    const wrong = lastLayer('oll-corners', 'Antisune');
    const detour = [...wrong, ...wrong, ...invertTurns(wrong), ...invertTurns(wrong)];
    const again = record([...START, ...SUNE, ...detour, ...T_PERM]);
    expect(again.lastLayer!.filter((look) => look.step === 'oll-corners')).toHaveLength(3);
    const corners = stage(again, 2).at(-1);
    expect(corners).toBe('Corners | Sune | 0.70');
  });

  it('says how a skipped PLL ended, and where you stopped', () => {
    expect(stage(record([...START, ...SUNE]), 3)).toEqual(['PLL, 0 turns', 'Case | Skip | ']);
    expect(stage(record([...START, ...SUNE, ...D(3)]), 3)).toEqual([
      'PLL, 1 turn',
      'Case | Skip | ',
      "Then | U' | 0.10",
    ]);
    const start = applyTurns(SOLVED, invertTurns([...SUNE, ...T_PERM]));
    const stopped = record(SUNE.slice(0, 3), start);
    expect(stage(stopped, 2)).toEqual([
      'OLL, —',
      'Edges | Skip | ',
      'Corners | *Sune*, *not finished* | ',
    ]);
    expect(stage(stopped, 3)).toEqual(['PLL, —', 'Case | Not reached | ']);
  });

  it('says that a pair was stuck', () => {
    const random = seededRandom(61);
    for (;;) {
      const from = randomCrossDone(random);
      const stuck = recognizePairs(from)!.find((p) => p.kind === 'stuck');
      const out = stuck && takeOutFor(from, stuck.pair)!;
      if (!out) continue;
      const turns = [...out.inserts, out.status].flatMap((a) =>
        turnsOf(withUFirst(a.pre, a.alg), a.frame),
      );
      const pairs = stage(record(turns, from), 1);
      if (!pairs.some((row) => row.includes('Stuck'))) continue;
      expect(pairs.find((row) => row.includes('Stuck'))).toMatch(
        /^Pair \d \| Stuck(, \*\d extra turns?\*)? \| \d\.\d\d$/,
      );
      return;
    }
  });

  it('shows what there is for a resync, an old solve and one without a cube', () => {
    expect(texts(solveDetails({ ...solve, resynced: true }))).toEqual([
      ['Cross, 1 turn'],
      ['F2L, 3 turns'],
      ['OLL, 7 turns', 'Corners | Sune | '],
      ['PLL, 14 turns', 'Case | T | '],
    ]);
    const { lastLayer: _, ...old } = solve;
    expect(stage({ ...old, format: 1 }, 2).at(-1)).toBe('Corners | Not known | 0.70');
    expect(stage({ ...old, format: 1 }, 3)).toEqual(['PLL, 14 turns', 'Case | Not known | ']);
    expect(solveDetails({ ...solve, splits: null })).toEqual([]);
  });
});

describe('the details of the means', () => {
  it('has the mean turns of the steps and the mean times of the parts', () => {
    const solves = [
      record([...START, ...SUNE, ...T_PERM]),
      record([...START, ...SUNE]),
      { ...record([...model('R B'), ...START]), penalty: { plus2s: 0, dnf: true } },
    ];
    const means = meanDetails(solves);
    expect(texts(means)).toEqual([
      ['Cross, 1.0 turns'],
      ['F2L, 3.0 turns', ...[1, 2, 3].map((n) => `Pair ${n} |  | —`), 'Pair 4 |  | 0.30'],
      ['OLL, 7.0 turns', 'Edges |  | —', 'Corners |  | 0.70'],
      ['PLL, 14.0 turns', 'Skips left out |  | 1'],
    ]);
    // Worked out once for each list.
    expect(meanDetails(solves)).toBe(means);
    expect(texts(meanDetails(solves, 1))[3]).toEqual(['PLL, 14.0 turns']);
    // Only a skip: nothing to average.
    const skip = record([...START, ...SUNE, ...D(1)]);
    expect(texts(meanDetails([skip]))[3]).toEqual(['PLL, —', 'Skips left out |  | 1']);
    expect(texts(meanDetails([]))[2]).toEqual(['OLL, —', 'Edges |  | —', 'Corners |  | —']);
  });
});
