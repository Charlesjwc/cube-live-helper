import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, type CubeState, type FaceTurn } from './cube';
import { F2L_CASES } from './algorithms';
import { pairFrame, recognizePairs, suggestPair, type PairStatus } from './f2l';
import {
  F2L_OFF_AFTER_UNDO_TURNS,
  startF2lTracker,
  trackF2lTurn,
  type F2lTracker,
} from './f2lTracker';
import {
  D,
  applyTurns,
  casePosition,
  pairSolved,
  randomCrossDone,
  seededRandom,
  turnsOf,
} from './f2l.fixture';
import { invertTurns, parseAlg } from './moves';
import { crossDone, f2lDone } from './stages';

type CaseStatus = Extract<PairStatus, { kind: 'case' }>;

/** A cube and its tracker, played one reported turn at a time. */
class Player {
  state: CubeState;
  tracker: F2lTracker;
  history: F2lTracker['kind'][] = [];
  lastPlayed: FaceTurn | null = null;
  played: FaceTurn[] = [];
  constructor(state: CubeState) {
    this.state = state;
    this.tracker = startF2lTracker(state);
  }
  play(turns: FaceTurn | FaceTurn[]): this {
    for (const turn of Array.isArray(turns) ? turns : [turns]) {
      this.state = applyTurn(this.state, turn);
      this.tracker = trackF2lTurn(this.tracker, turn, this.state);
      this.history.push(this.tracker.kind);
      this.lastPlayed = turn;
      this.played.push(turn);
    }
    return this;
  }
  get kind() {
    return this.tracker.kind;
  }
  ready() {
    if (this.tracker.kind !== 'ready') throw new Error(`expected ready, got ${this.tracker.kind}`);
    return this.tracker;
  }
  following() {
    if (this.tracker.kind !== 'following')
      throw new Error(`expected following, got ${this.tracker.kind}`);
    return this.tracker;
  }
}

const quarterU = (pre: number): FaceTurn => ({ face: 'D', amount: pre === 3 ? 3 : 1 });

function asCase(p: PairStatus): CaseStatus {
  if (p.kind !== 'case') throw new Error(`pair ${p.pair} is ${p.kind}`);
  return p;
}

/**
 * Play one turn (or one written step) of `pair`'s shown algorithm, the way the screen shows it:
 * from ready, a quarter U for the U turns first, else the first written step; while following,
 * the next written step of that pair's candidate.
 */
function playNext(p: Player, pair: number): void {
  const t = p.tracker;
  if (t.kind === 'ready') {
    const status = asCase(t.pairs[pair]);
    if (status.pre !== 0) p.play(quarterU(status.pre));
    else p.play(parseAlg(status.alg, status.frame).steps[0].turns);
  } else if (t.kind === 'following') {
    const c = t.candidates.find((x) => x.pair === pair);
    if (!c) throw new Error(`pair ${pair} is no longer a candidate`);
    p.play(parseAlg(c.text, c.frame).steps[c.done].turns);
  } else {
    throw new Error(`cannot play from ${t.kind}`);
  }
}

/** Play `pair`'s shown algorithm until that pair is solved. */
function insertPair(p: Player, pair: number, limit = 40): void {
  for (let i = 0; i < limit && !pairSolved(p.state, pair); i++) {
    playNext(p, pair);
    expect(p.kind).not.toBe('idle');
    expect(p.kind).not.toBe('off');
  }
  expect(pairSolved(p.state, pair)).toBe(true);
}

/** Random cross-done positions with at least two pairs that are cases. */
function twoCasePositions(seed: number, count: number): CubeState[] {
  const random = seededRandom(seed);
  const out: CubeState[] = [];
  while (out.length < count) {
    const s = randomCrossDone(random);
    const cases = recognizePairs(s)!.filter((p) => p.kind === 'case');
    if (cases.length >= 2) out.push(s);
  }
  return out;
}

describe('every case, every pair, every U turn', () => {
  for (let pair = 0; pair < 4; pair++) {
    it(`follows all 41 cases for pair ${pair} to the end`, () => {
      for (const c of F2L_CASES) {
        for (let a = 0; a < 4; a++) {
          const label = `case ${c.number} a ${a}`;
          const p = new Player(casePosition(pair, c.number, a));
          // Your U turns first: each gives a new ready, until the shown pre is 0.
          for (let i = 0; i < 3 && asCase(p.ready().pairs[pair]).pre !== 0; i++) {
            p.play(quarterU(asCase(p.ready().pairs[pair]).pre));
            expect(p.kind, label).toBe('ready');
          }
          expect(asCase(p.ready().pairs[pair]).pre, label).toBe(0);
          // A U turn at the start of the shown algorithm is followed live too.
          for (let i = 0; i < 3; i++) {
            const shown = asCase(p.ready().pairs[pair]).alg;
            if (!/^U/.test(shown)) break;
            p.play(parseAlg(shown, pairFrame(pair)).steps[0].turns);
            expect(p.kind, label).toBe('ready');
          }
          expect(asCase(p.ready().pairs[pair]).alg, label).not.toMatch(/^U/);
          // The first non-U turn starts following this pair.
          playNext(p, pair);
          if (p.kind !== 'done') {
            expect(p.kind, label).toBe('following');
            expect(p.following().candidates[0].pair, label).toBe(pair);
          }
          insertPair(p, pair);
          expect(p.kind, label).toBe('done');
          expect(p.history, label).not.toContain('idle');
          expect(p.history, label).not.toContain('off');
        }
      }
    });
  }
});

describe('starting with d (case 9)', () => {
  for (let pair = 0; pair < 4; pair++) {
    it(`follows the d in pair ${pair} instead of taking it as a U turn`, () => {
      const p = new Player(casePosition(pair, 9, 0));
      const status = asCase(p.ready().pairs[pair]);
      expect(status).toMatchObject({ pre: 0, alg: "d R' U2 R d' R U R'" });
      const dTurn = parseAlg('d', pairFrame(pair)).steps[0].turns;
      expect(dTurn[0].face).toBe('D'); // the cube reports it like a U turn
      p.play(dTurn);
      expect(p.following().candidates[0]).toMatchObject({ pair, done: 1 });
      insertPair(p, pair);
      expect(p.kind).toBe('done');
    });
  }

  it("still takes a plain U turn before case 9 as a U turn when it isn't the d", () => {
    const p = new Player(casePosition(0, 9, 0));
    const d = parseAlg('d', pairFrame(0)).steps[0].turns[0];
    p.play({ face: 'D', amount: d.amount === 1 ? 3 : 1 });
    expect(p.kind).toBe('ready');
  });
});

describe('half turns', () => {
  for (const split of [
    [1, 1],
    [3, 3],
  ] as const) {
    it(`a U2 played as two quarter turns (${split.join(', ')}) stays following`, () => {
      const p = new Player(casePosition(0, 17, 0)); // R U2 R' U' R U R'
      const status = asCase(p.ready().pairs[0]);
      const steps = parseAlg(status.alg, status.frame).steps;
      for (const step of steps) {
        if (step.text === 'U2') {
          p.play({ face: step.turns[0].face, amount: split[0] });
          expect(p.kind).toBe('following');
          p.play({ face: step.turns[0].face, amount: split[1] });
        } else {
          p.play(step.turns);
        }
        if (p.kind !== 'done') expect(p.kind).toBe('following');
      }
      expect(p.kind).toBe('done');
    });
  }
});

describe('the cross moved mid-algorithm', () => {
  it('never goes idle while the algorithm moves cross edges', () => {
    const p = new Player(casePosition(2, 37, 0));
    const status = asCase(p.ready().pairs[2]);
    const steps = parseAlg(status.alg, status.frame).steps;
    let crossBroken = false;
    for (const step of steps) {
      p.play(step.turns);
      if (!crossDone(p.state)) crossBroken = true;
      expect(p.kind).not.toBe('idle');
    }
    expect(crossBroken).toBe(true);
    expect(p.kind).toBe('done');
  });
});

function parseOurs(text: string): FaceTurn[] {
  return text.split(' ').map((x) => ({ face: x as FaceTurn['face'], amount: 1 }));
}

const OPPOSITE: Record<string, string> = { R: 'L', L: 'R', F: 'B', B: 'F', U: 'D', D: 'U' };

/**
 * Six off-path turns that never cancel: a side face that is neither the face of `first` (the
 * turn just made) nor its opposite, alternating with our D.
 */
function offTurnsAfter(first: FaceTurn): FaceTurn[] {
  const side = (['R', 'F', 'L', 'B'] as const).find(
    (f) => f !== first.face && f !== OPPOSITE[first.face],
  )!;
  return parseOurs(`${side} D ${side} D ${side} D`);
}

/** Start the suggested pair's algorithm (past any U turns first); returns the pair. */
function startSuggested(p: Player): number {
  const pair = p.ready().suggested!;
  while (p.kind === 'ready') playNext(p, pair);
  expect(p.kind).toBe('following');
  return pair;
}

describe('going off', () => {
  it(`goes off after more than ${F2L_OFF_AFTER_UNDO_TURNS} undo turns, and back when a pair goes in`, () => {
    let inserted = 0;
    for (const s of twoCasePositions(11, 20)) {
      const p = new Player(s);
      startSuggested(p);
      const OFF_TURNS = offTurnsAfter(p.lastPlayed!);
      const before = p.state;
      const started = p.played.slice(p.played.length - 1); // the turn that started following
      p.play(OFF_TURNS.slice(0, 5));
      expect(p.kind).toBe('following');
      p.play(OFF_TURNS[5]);
      expect(p.kind).toBe('off');
      // Undoing does not bring it back: only a pair going in does.
      p.play(invertTurns(OFF_TURNS));
      expect(p.kind).toBe('off');
      expect(p.state).toEqual(before);
      // Back to where the pairs were recognized (still off), then insert any pair, its
      // algorithm shown from that recognized position.
      p.play(invertTurns(started));
      expect(p.kind).toBe('off');
      const pairs = recognizePairs(p.state)!;
      const target = suggestPair(pairs)!;
      const shown = asCase(pairs[target]);
      p.play([...D(shown.pre), ...turnsOf(shown.alg, shown.frame)]);
      expect(pairSolved(p.state, target)).toBe(true);
      expect(['ready', 'done']).toContain(p.kind);
      inserted++;
    }
    expect(inserted).toBe(20);
  });

  it('comes back from off when the algorithm in progress is finished', () => {
    let checked = 0;
    for (const s of twoCasePositions(12, 20)) {
      const p = new Player(s);
      const pair = startSuggested(p);
      const OFF_TURNS = offTurnsAfter(p.lastPlayed!);
      const c = p.following().candidates.find((x) => x.pair === pair)!;
      const rest = parseAlg(c.text, c.frame)
        .steps.slice(c.done)
        .flatMap((x) => x.turns);
      p.play(OFF_TURNS).play(invertTurns(OFF_TURNS));
      expect(p.kind).toBe('off');
      p.play(rest);
      expect(pairSolved(p.state, pair)).toBe(true);
      expect(['ready', 'done']).toContain(p.kind);
      if (p.kind === 'ready') expect(p.ready().pairs[pair].kind).toBe('solved');
      checked++;
    }
    expect(checked).toBe(20);
  });

  it('a broken cross keeps it off', () => {
    const p = new Player(twoCasePositions(13, 1)[0]);
    startSuggested(p);
    p.play(offTurnsAfter(p.lastPlayed!));
    expect(p.kind).toBe('off');
    p.play(parseOurs('F'));
    expect(crossDone(p.state)).toBe(false);
    expect(p.kind).toBe('off');
  });
});

describe('five is not off', () => {
  it('stays following through 5 off-path turns, and their inverse returns to the path', () => {
    for (const s of twoCasePositions(14, 20)) {
      const p = new Player(s);
      const pair = startSuggested(p);
      const done = p.following().candidates[0].done;
      const five = offTurnsAfter(p.lastPlayed!).slice(0, 5);
      p.play(five);
      expect(p.following().offPath).toHaveLength(5);
      p.play(invertTurns(five));
      expect(p.following().offPath).toEqual([]);
      expect(p.following().candidates[0].done).toBe(done);
      insertPair(p, pair);
      expect(['ready', 'done']).toContain(p.kind);
    }
  });

  it('off-path turns from ready, undone, return to ready', () => {
    const p = new Player(twoCasePositions(15, 1)[0]);
    p.play(parseOurs('L B'));
    expect(p.ready().offPath).toHaveLength(2);
    // A U turn now is an off-path turn, not a U turn before starting.
    p.play({ face: 'D', amount: 1 });
    expect(p.ready().offPath).toHaveLength(3);
    p.play(invertTurns(p.ready().offPath));
    expect(p.ready().offPath).toEqual([]);
  });
});

describe('another pair than the suggestion', () => {
  it('switches to the pair you are doing, without a warning', () => {
    let checked = 0;
    for (const s of twoCasePositions(16, 30)) {
      const p = new Player(s);
      const ready = p.ready();
      const other = ready.pairs.find((x) => x.kind === 'case' && x.pair !== ready.suggested)!;
      insertPair(p, other.pair);
      expect(p.history).not.toContain('off');
      expect(['ready', 'done']).toContain(p.kind);
      if (p.kind === 'ready') expect(p.ready().pairs[other.pair].kind).toBe('solved');
      checked++;
    }
    expect(checked).toBe(30);
  });

  it('shows the other pair once its turns tell them apart', () => {
    let switched = 0;
    for (const s of twoCasePositions(17, 30)) {
      const p = new Player(s);
      const ready = p.ready();
      const other = ready.pairs.find((x) => x.kind === 'case' && x.pair !== ready.suggested)!;
      while (p.kind === 'ready') playNext(p, other.pair);
      for (let i = 0; i < 30 && p.kind === 'following'; i++) {
        if (p.following().candidates[0].pair === other.pair) {
          switched++;
          break;
        }
        playNext(p, other.pair);
      }
    }
    expect(switched).toBe(30);
  });
});

describe('your own way', () => {
  it('goes straight to the next ready when a pair goes in off the path', () => {
    // Search for a sequence of at most 4 turns from ready that never lands on a path and puts
    // a pair in.
    const MOVES: FaceTurn[] = (['R', 'L', 'F', 'B', 'D'] as const).flatMap((face) =>
      ([1, 2, 3] as const).map((amount) => ({ face, amount })),
    );
    let found: { start: CubeState; turns: FaceTurn[] } | null = null;
    const search = (p: Player, turns: FaceTurn[], start: CubeState): boolean => {
      if (turns.length > 0 && p.kind !== 'ready' && p.kind !== 'following') {
        return false;
      }
      if (turns.length >= 4) return false;
      for (const m of MOVES) {
        if (turns.length === 0 && m.face === 'D') continue; // that is a U turn before starting
        const q = Object.assign(Object.create(Player.prototype), p, { history: [] }) as Player;
        q.play(m);
        const next = [...turns, m];
        const t = p.tracker;
        if (
          t.kind === 'ready' &&
          t.pairs.some((x) => x.kind !== 'solved' && pairSolved(q.state, x.pair)) &&
          crossDone(q.state)
        ) {
          // It went in off the path if the tracker never followed on the way.
          found = { start, turns: next };
          return true;
        }
        if (q.kind === 'ready' && q.ready().offPath.length === next.length) {
          if (search(q, next, start)) return true;
        }
      }
      return false;
    };
    for (const s of twoCasePositions(18, 40)) {
      if (search(new Player(s), [], s)) break;
    }
    expect(found).not.toBeNull();
    const { start, turns } = found!;
    expect(turns.length).toBeLessThanOrEqual(F2L_OFF_AFTER_UNDO_TURNS);
    const p = new Player(start);
    p.play(turns);
    expect(p.history.slice(0, -1).every((k) => k === 'ready')).toBe(true);
    expect(['ready', 'done']).toContain(p.kind);
    if (p.kind === 'ready') expect(p.ready().offPath).toEqual([]);
  });
});

describe('full F2L', () => {
  it('solves 200 random cross-done positions to done', () => {
    const random = seededRandom(19);
    for (let i = 0; i < 200; i++) {
      const p = new Player(randomCrossDone(random));
      for (let guard = 0; guard < 400 && p.kind !== 'done'; guard++) {
        const t = p.tracker;
        if (t.kind === 'following') {
          playNext(p, t.candidates[0].pair);
        } else if (t.kind === 'ready' && t.suggested !== null && t.offPath.length === 0) {
          playNext(p, t.suggested);
        } else {
          // Off, or nothing to suggest: drive from the cube itself.
          const pairs = recognizePairs(p.state)!;
          const target = suggestPair(pairs);
          if (target !== null) {
            const shown = asCase(pairs[target]);
            p.play([...D(shown.pre), ...turnsOf(shown.alg, shown.frame)]);
          } else {
            const stuck = pairs.find((x) => x.kind === 'stuck')!;
            if (stuck.kind !== 'stuck') throw new Error('no stuck pair');
            const slot = stuck.corner ?? stuck.edge!;
            p.play(turnsOf("R U R'", pairFrame(slot)));
          }
        }
        expect(p.kind).not.toBe('idle');
      }
      expect(p.kind).toBe('done');
      expect(f2lDone(p.state)).toBe(true);
    }
  });
});

describe('start, idle and done', () => {
  it('is idle with no cube state or the cross not done', () => {
    expect(startF2lTracker(null)).toEqual({ kind: 'idle' });
    expect(startF2lTracker(applyAlg(SOLVED, 'R'))).toEqual({ kind: 'idle' });
  });

  it('is done when F2L is done; your U keeps it done', () => {
    expect(startF2lTracker(SOLVED)).toEqual({ kind: 'done' });
    // F2L done with the last layer scrambled (our D is your top).
    expect(startF2lTracker(applyAlg(SOLVED, "L D L' D L D2 L'"))).toEqual({ kind: 'done' });
    const q = new Player(SOLVED);
    q.play({ face: 'D', amount: 1 });
    expect(q.kind).toBe('done');
    q.play({ face: 'R', amount: 1 });
    expect(q.kind).toBe('idle');
    q.play({ face: 'R', amount: 3 });
    expect(q.kind).toBe('done');
  });

  it('from idle, recognizes once the cross is done', () => {
    const p = new Player(applyTurns(casePosition(0, 1, 0), turnsOf('F', pairFrame(1))));
    expect(p.kind).toBe('idle');
    p.play(invertTurns(turnsOf('F', pairFrame(1))));
    expect(p.kind).toBe('ready');
  });

  it('a ready tracker names every pair and the suggestion', () => {
    const p = new Player(casePosition(3, 17, 2));
    const t = p.ready();
    expect(t.pairs).toHaveLength(4);
    expect(t.suggested).toBe(3);
    expect(t.offPath).toEqual([]);
  });
});
