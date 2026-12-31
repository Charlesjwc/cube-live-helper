import { describe, expect, it } from 'vitest';
import { ALGORITHMS, findAlgorithm } from './algorithms';
import { finalAuf, holdAdvice, recognize } from './cases';
import { bestCross } from './cross';
import {
  FACES,
  SOLVED,
  applyTurn,
  between,
  parseFaceTurn,
  sameState,
  type CubeState,
  type FaceTurn,
} from './cube';
import { recognizePairs, suggestPair, takeOut } from './f2l';
import { D, applyTurns, seededRandom, turnsOf } from './f2l.fixture';
import { CROSS, F2L, OLL, PLL } from './knownSolve.fixture';
import { LL_FRAMES, invertTurns, turnU } from './moves';
import { crossDone, f2lDone, ollEdgesDone, stagesDone } from './stages';
import { stagesLeft, timedTries } from './timedTries';
import { computeSplits, computeSubSplits, statesAfter } from './timing';
import { stageTries, type Try } from './tries';

const turns = (alg: string): FaceTurn[] =>
  alg
    .split(' ')
    .filter(Boolean)
    .map((text) => parseFaceTurn(text)!);

/** The tries as text: "oll x 4-7" is a mistake, "oll -" a skip, "pll 8-9". */
const text = (tries: Try[]) =>
  tries.map((t) =>
    [t.stage, t.mistake ? 'x' : '', t.to < t.from ? '-' : `${t.from}-${t.to}`]
      .filter(Boolean)
      .join(' '),
  );

/** The tries of a solve that ends solved with these turns. */
function solved(...algs: string[]) {
  const all = turns(algs.join(' '));
  const start = applyTurns(SOLVED, invertTurns(all));
  return { start, all, states: statesAfter(start, all) };
}
const triesOf = (...algs: string[]) => {
  const { start, states } = solved(...algs);
  return text(stageTries(start, states));
};
const inverse = (alg: string) =>
  invertTurns(turns(alg))
    .map((t) => t.face + ['', '', '2', "'"][t.amount])
    .join(' ');

/** Turns that lose the cross for longer than an insert does, and turns that keep F2L open. */
const LOSE_CROSS = "F R B U' L F2 R'";

/**
 * A slip in Sune (L' for L at the fifth turn) that solves F2L again another way, and leaves another OLL.
 * T, which also starts with L D L', is left at the fourth turn.
 */
const SLIP = "L D L' D L' D' L2 D' L2 D2 L";

/** Someone who solves the way the app shows, with room for mistakes. */
class Solver {
  all: FaceTurn[] = [];
  states: CubeState[] = [];
  constructor(
    readonly start: CubeState,
    public state = start,
  ) {}

  play(some: FaceTurn[]): void {
    for (const turn of some) {
      this.state = applyTurn(this.state, turn);
      this.all.push(turn);
      this.states.push(this.state);
    }
  }

  solveF2l(): void {
    this.play(bestCross(this.state));
    while (!f2lDone(this.state)) {
      const pairs = recognizePairs(this.state)!;
      const pair = suggestPair(pairs);
      const status = pair === null ? null : pairs[pair];
      const next = status?.kind === 'case' ? status : takeOut(this.state, pairs)!;
      this.play([...D(next.pre), ...turnsOf(next.alg, next.frame)]);
    }
  }

  /** The turns of the next last-layer step. */
  nextStep(): FaceTurn[] {
    const rec = recognize(this.state)!;
    if (!('name' in rec)) return D(finalAuf(this.state) ?? 0);
    const algorithm = findAlgorithm(rec.step, rec.name)!;
    const { auf, frame } = holdAdvice(this.state, algorithm, null);
    return [...D(auf), ...turnsOf(algorithm.alg, frame)];
  }

  solveTo(stages: number): void {
    while (stagesDone(this.state) < stages) this.play(this.nextStep());
  }
}

function randomTurns(random: () => number, count: number): FaceTurn[] {
  const out: FaceTurn[] = [];
  while (out.length < count) {
    const face = FACES[Math.floor(random() * 6)];
    if (out.at(-1)?.face === face) continue;
    out.push({ face, amount: (1 + Math.floor(random() * 3)) as 1 | 2 | 3 });
  }
  return out;
}

const newSolver = (random: () => number) => new Solver(applyTurns(SOLVED, randomTurns(random, 25)));

/** Every turn up to the solving one is in one try, in order. */
function expectCovered(tries: Try[], states: CubeState[]) {
  let next = 0;
  for (const t of tries) {
    expect(t.from).toBe(next);
    next = t.to + 1;
  }
  const solvedAt = states.findIndex((s) => sameState(s, SOLVED));
  expect(next).toBe(solvedAt < 0 ? states.length : solvedAt + 1);
}

const timesOf = (all: FaceTurn[]) => all.map((_, i) => (i + 1) * 100);

describe('between', () => {
  it('gives what the turns between two states do', () => {
    const random = seededRandom(3);
    for (let i = 0; i < 20; i++) {
      const from = applyTurns(SOLVED, randomTurns(random, 20));
      const some = randomTurns(random, 7);
      expect(between(from, applyTurns(from, some))).toEqual(applyTurns(SOLVED, some));
    }
  });
});

describe('a solve without a mistake', () => {
  it('has the four steps', () => {
    expect(triesOf(CROSS, F2L, OLL, PLL)).toEqual([
      'cross 0-0',
      'f2l 1-3',
      'oll 4-10',
      'pll 11-24',
    ]);
    expect(triesOf(CROSS, F2L, PLL)).toEqual(['cross 0-0', 'f2l 1-3', 'oll -', 'pll 4-17']);
    expect(triesOf(CROSS, F2L)).toEqual(['cross 0-0', 'f2l 1-3', 'oll -', 'pll -']);
  });

  it('gives the same numbers as the splits, in 300 simulated solves, also when stopped early', () => {
    const random = seededRandom(1);
    for (let i = 0; i < 300; i++) {
      const s = newSolver(random);
      s.solveF2l();
      s.solveTo(4);
      const count = i % 3 === 0 ? Math.floor(random() * s.all.length) : s.all.length;
      const [all, states] = [s.all.slice(0, count), s.states.slice(0, count)];
      const tries = stageTries(s.start, states);
      expect(tries.some((t) => t.mistake)).toBe(false);
      expectCovered(tries, states);
      const times = timesOf(all);
      const splits = computeSplits({
        startDone: stagesDone(s.start),
        turns: all.map((turn, k) => ({ turn, done: stagesDone(states[k]) })),
        times,
      });
      const input = { start: s.start, turns: all, states, times };
      const sub = computeSubSplits(input);
      const timed = timedTries(input);
      for (const t of timed) {
        const split = splits[t.stage];
        expect(t.end).toBe(split ? split.at : null);
        if (split) expect(t.moves).toBe(split.moves);
        for (const p of t.parts) {
          expect(p.end).toBe(sub[p.part]?.at ?? null);
          if (sub[p.part]) expect(p.moves).toBe(sub[p.part]!.moves);
        }
      }
      expect(stagesLeft(timed).every((stage) => splits[stage] === null)).toBe(true);
    }
  });

  it('may use a whole wrong algorithm that keeps F2L', () => {
    const random = seededRandom(2);
    let mistakes = 0;
    for (let i = 0; i < 310; i++) {
      const s = newSolver(random);
      s.solveF2l();
      if (i % 2) s.solveTo(3);
      const frame = LL_FRAMES[Math.floor(random() * 4)];
      s.play([...D(Math.floor(random() * 4)), ...turnsOf(ALGORITHMS[i % 31].alg, frame)]);
      s.solveTo(4);
      if (stageTries(s.start, s.states).some((t) => t.mistake)) mistakes++;
    }
    expect(mistakes).toBe(0);
  });

  it('may undo an algorithm back to the start, with U turns', () => {
    expect(triesOf(CROSS, F2L, 'D L D', "D' D' L' D'", OLL, PLL)).toHaveLength(4);
    // Off the algorithm and all the way back.
    expect(triesOf(CROSS, F2L, "L D F B'", "B F' D' L' D", OLL, PLL)).toHaveLength(4);
  });

  it('may have your own OLL edges or your own PLL, which solves F2L halfway', () => {
    // "F U R U' R' F'": in the app the same case has "F R U R' U' F'" from another side.
    const edges = "F D L D' L' F'";
    expect(triesOf(CROSS, F2L, edges, OLL, PLL)).toHaveLength(4);
    // Two Sunes and an Antisune at the wrong angle: F2L is solved in between, OLL is not.
    const own = `${OLL} D ${inverse(OLL)} D'`;
    expect(triesOf(CROSS, F2L, OLL, own)).toHaveLength(4);
  });

  it('has no algorithm where one wrong turn solves F2L again off every known path', () => {
    // So a mistake always has turns after it, today. The rule covers it for algorithms to come.
    for (const algorithm of ALGORITHMS) {
      const all = turnsOf(algorithm.alg, LL_FRAMES[0]);
      const start = applyTurns(SOLVED, invertTurns(all));
      const states = statesAfter(start, all);
      for (let n = 1; n < all.length; n++) {
        for (const face of FACES) {
          for (const amount of [1, 2, 3] as const) {
            const wrong = applyTurn(states[n - 1], { face, amount });
            if (f2lDone(states[n - 1]) || !f2lDone(wrong)) continue;
            const tries = stageTries(start, [...states.slice(0, n), wrong]);
            expect(tries.some((t) => t.mistake)).toBe(false);
          }
        }
      }
    }
  });
});

describe('a mistake', () => {
  /** The known solve with a slip at the start of OLL, of PLL, or more of them. */
  const slipped = (slips: { oll?: number; pll?: number }) => {
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    s.play(turns(`${CROSS} ${F2L}`));
    for (let i = 0; i < (slips.oll ?? 0); i++) s.play(turns(SLIP));
    s.solveTo(3);
    for (let i = 0; i < (slips.pll ?? 0); i++) s.play(turns(SLIP));
    s.solveTo(4);
    const tries = stageTries(s.start, s.states);
    expectCovered(tries, s.states);
    return { ...s, tries, list: text(tries) };
  };
  const stagesOf = (tries: Try[]) => tries.map((t) => t.stage + (t.mistake ? ' x' : '')).join(', ');

  it('in OLL ends at the wrong turn, then come F2L and OLL', () => {
    const { tries, list } = slipped({ oll: 1 });
    expect(list.slice(0, 4)).toEqual(['cross 0-0', 'f2l 1-3', 'oll x 4-8', 'f2l 9-14']);
    expect(stagesOf(tries)).toBe('cross, f2l, oll x, f2l, oll, pll');
  });

  it('in PLL is followed by OLL too, here with the cross open for 6 turns', () => {
    const { tries, list } = slipped({ pll: 1 });
    expect(list.slice(2, 6)).toEqual(['oll 4-10', 'pll x 11-14', 'cross 15-21', 'f2l -']);
    expect(stagesOf(tries)).toBe('cross, f2l, oll, pll x, cross, f2l, oll, pll');
  });

  it('has the cross too when it stays broken for 6 turns or more', () => {
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    s.play(turns(`${CROSS} ${F2L} L D ${LOSE_CROSS}`));
    s.solveF2l();
    s.solveTo(4);
    const tries = stageTries(s.start, s.states);
    expect(tries.map((t) => t.stage)).toEqual([
      'cross',
      'f2l',
      'oll',
      'cross',
      'f2l',
      'oll',
      'pll',
    ]);
    expect(tries[2]).toMatchObject({ mistake: true, from: 4, to: 6 });
    expect(crossDone(s.states[tries[3].to])).toBe(true);
    expect(crossDone(s.states[tries[3].to - 1])).toBe(false);
    expectCovered(tries, s.states);
  });

  it('can happen twice in a row, and in both OLL and PLL', () => {
    expect(stagesOf(slipped({ oll: 2, pll: 1 }).tries)).toBe(
      'cross, f2l, oll x, f2l, oll x, cross, f2l, oll, pll x, cross, f2l, oll, pll',
    );
  });

  it('in F2L ends at the turn that broke the cross', () => {
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    s.play(turns(`${CROSS} D ${LOSE_CROSS}`));
    s.solveF2l();
    s.solveTo(4);
    const tries = stageTries(s.start, s.states);
    expect(tries.slice(0, 2)).toEqual([
      { stage: 'cross', from: 0, to: 0, mistake: false },
      { stage: 'f2l', from: 1, to: 2, mistake: true },
    ]);
    expect(tries.map((t) => t.stage)).toEqual(['cross', 'f2l', 'cross', 'f2l', 'oll', 'pll']);
  });

  it('ends in the attempt that failed, not in a whole algorithm before it', () => {
    // On Sune: all of H, which starts the same and keeps F2L, and then turns on no algorithm.
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    const h = turnsOf(findAlgorithm('oll-corners', 'H')!.alg, LL_FRAMES[0]);
    s.play([...turns(`${CROSS} ${F2L}`), ...h]);
    const kept = s.all.length;
    s.play(turns("U L D L' U'"));
    s.solveF2l();
    s.solveTo(4);
    const mistake = stageTries(s.start, s.states).find((t) => t.mistake);
    if (mistake) expect(mistake.to).toBeGreaterThanOrEqual(kept);
    expect(mistake).toBeDefined();
  });

  it('only shows once F2L is solved again', () => {
    const { start, states } = slipped({ oll: 1 });
    expect(text(stageTries(start, states.slice(0, 14)))).toEqual([
      'cross 0-0',
      'f2l 1-3',
      'oll 4-13',
    ]);
    expect(text(stageTries(start, states.slice(0, 15)))).toEqual([
      'cross 0-0',
      'f2l 1-3',
      'oll x 4-8',
      'f2l 9-14',
    ]);
  });

  it('is never made after the cube is solved', () => {
    const { start, all } = solved(CROSS, F2L, OLL, PLL);
    const more = [...all, ...turns("L D L' F L D' L' F' L D L' F R B")];
    const tries = stageTries(start, statesAfter(start, more));
    expect(text(tries)).toEqual(['cross 0-0', 'f2l 1-3', 'oll 4-10', 'pll 11-24']);
    const timed = timedTries({
      start,
      turns: more,
      states: statesAfter(start, more),
      times: timesOf(more),
      solvedAt: 9000,
    });
    expect(timed.at(-1)).toMatchObject({ start: 1100, end: 9000, moves: 14 });
  });

  it('is found after an algorithm broken off with random turns, or nothing was redone', () => {
    const random = seededRandom(4);
    const counts = { found: 0, all: 0 };
    for (let i = 0; i < 400; i++) {
      const s = newSolver(random);
      s.solveF2l();
      if (i % 2) s.solveTo(3);
      const algorithm = s.nextStep();
      if (algorithm.length < 3) continue;
      const [before, first] = [s.state, s.all.length];
      s.play(algorithm.slice(0, 1 + Math.floor(random() * (algorithm.length - 1))));
      const right = s.all.length;
      s.play(randomTurns(random, 4));
      if (f2lDone(s.state) || recognizePairs(s.state)?.every((p) => p.kind === 'stuck')) continue;
      const broken = s.all.length;
      try {
        s.solveF2l();
      } catch {
        continue; // One of the rare positions where no single insert works.
      }
      const again = s.state;
      s.solveTo(4);
      counts.all++;
      const tries = stageTries(s.start, s.states);
      expectCovered(tries, s.states);
      const mistake = tries.find((t) => t.mistake);
      if (mistake) {
        counts.found++;
        expect(mistake.from).toBe(first);
        // It ends at the wrong turn, unless a later one was back on the algorithm.
        if (mistake.to !== right) expect(mistake.to).toBeGreaterThan(right);
        expect(mistake.to).toBeLessThan(s.all.length);
        const timed = timedTries({
          start: s.start,
          turns: s.all,
          states: s.states,
          times: timesOf(s.all),
        });
        const total = timed.reduce((sum, t) => sum + t.end! - t.start, 0);
        expect(total).toBe(s.all.length * 100);
      } else {
        const undone = [0, 1, 2, 3].some((u) => sameState(turnU(before, u), again));
        const ownWay = !ollEdgesDone(before) && ollEdgesDone(again);
        const known = ALGORITHMS.some(({ alg }) =>
          LL_FRAMES.some((frame) =>
            [0, 1, 2, 3].some((u) =>
              statesAfter(turnU(before, u), turnsOf(alg, frame)).some((x) => sameState(x, again)),
            ),
          ),
        );
        const kept = i % 2 === 1 && stagesDone(again) >= 3;
        const inBetween = s.states.slice(broken - 4, -1).some(f2lDone);
        expect(undone || ownWay || known || kept || inBetween).toBe(true);
      }
    }
    expect(counts.found / counts.all).toBeGreaterThan(0.65);
  });

  it('takes less than 20 ms to find', () => {
    const { start, states } = slipped({ oll: 1, pll: 1 });
    stageTries(start, states);
    const before = performance.now();
    for (let i = 0; i < 20; i++) stageTries(start, states);
    expect((performance.now() - before) / 20).toBeLessThan(20);
  });
});

describe('the parts of a try', () => {
  it('are only those done in it, and the one that failed', () => {
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    s.play(turns(`${CROSS} ${F2L} ${SLIP}`));
    s.solveTo(4);
    const [, first, failed, again, oll] = timedTries({
      start: s.start,
      turns: s.all,
      states: s.states,
      times: timesOf(s.all),
    });
    expect(first.parts.map((p) => p.part)).toEqual(['pair1', 'pair2', 'pair3', 'pair4']);
    expect(failed).toMatchObject({ mistake: true, again: false, start: 400, end: 900, moves: 5 });
    // Sune starts with the edges right, so they are a skip and the corners failed.
    expect(failed.parts).toEqual([
      { part: 'ollEdges', start: 400, end: 400, moves: 0, failed: false },
      { part: 'ollCorners', start: 400, end: 900, moves: 5, failed: true },
    ]);
    // The cross and all pairs came back with the same turn: no pair went in after the cross.
    expect(again).toMatchObject({ stage: 'f2l', again: true, start: 900, end: 1500, parts: [] });
    expect(oll.parts[0]).toMatchObject({ part: 'ollEdges', start: 1500, end: 1500, moves: 0 });
  });

  it('are the pairs that went in after the cross was whole again', () => {
    // Off Sune at the fourth turn, with three pairs home, and then more are taken out.
    const s = new Solver(solved(CROSS, F2L, OLL, PLL).start);
    s.play(turns(`${CROSS} ${F2L} L D L' D' F D' F' D R D2 R'`));
    s.solveF2l();
    s.solveTo(4);
    const tries = timedTries({
      start: s.start,
      turns: s.all,
      states: s.states,
      times: timesOf(s.all),
    });
    const again = tries.find((t) => t.stage === 'f2l' && t.again)!;
    expect(again.parts.map((p) => p.part)).toEqual(['pair4']);
    expect(again.parts.at(-1)).toMatchObject({ part: 'pair4', end: again.end });
    expect(again.parts[0].start).toBe(again.start);
  });

  it('are the step you are on, before its first turn too', () => {
    const { start, all, states } = solved(CROSS, F2L, OLL, PLL);
    const upTo = (n: number) =>
      timedTries({
        start,
        turns: all.slice(0, n),
        states: states.slice(0, n),
        times: timesOf(all.slice(0, n)),
      });
    expect(upTo(0)).toMatchObject([{ stage: 'cross', start: 0, end: null, turns: [] }]);
    expect(stagesLeft(upTo(0))).toEqual(['f2l', 'oll', 'pll']);
    expect(upTo(1).at(-1)).toMatchObject({
      stage: 'f2l',
      end: null,
      parts: [{ end: 100 }, { end: 100 }, { end: 100 }, { start: 100, end: null }],
    });
    expect(stagesLeft(upTo(25))).toEqual([]);
  });
});
