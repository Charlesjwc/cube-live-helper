import { describe, expect, it } from 'vitest';
import { SOLVED, applyAlg, applyTurn, type CubeState, type FaceTurn } from './cube';
import { F2L_CASES } from './algorithms';
import { pairFrame, recognizePairs, suggestPair, type PairStatus } from './f2l';
import {
  F2L_OFF_AFTER_UNDO_TURNS,
  F2L_RESTART_AFTER_BROKEN_TURNS,
  f2lPause,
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

/** Your U turns for `pre`, as quarter turns (U2 as two U). */
const preTurns = (pre: number): FaceTurn[] =>
  pre === 0 ? [] : Array<FaceTurn>(pre === 3 ? 1 : pre).fill(quarterU(pre));

/**
 * Play the next part of `pair`'s shown algorithm, the way the screen shows it. From ready: the
 * U turns first (quarter turns), the algorithm's leading U and d turns, and its first step that
 * is not a U, which starts following. While following: the next written step of that pair.
 */
function playNext(p: Player, pair: number): void {
  const t = p.tracker;
  if (t.kind === 'ready') {
    if (t.offPath.length > 0) throw new Error('ready with off-path turns');
    const status = asCase(t.pairs[pair]);
    const steps = parseAlg(status.alg, status.frame).steps;
    const first = steps.findIndex((x) => x.turns.some((turn) => turn.face !== 'D'));
    p.play([...preTurns(status.pre), ...steps.slice(0, first + 1).flatMap((x) => x.turns)]);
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
          const ready = p.ready();
          const status = asCase(ready.pairs[pair]);
          // Your U turns first: the tracker stays the same ready, so the screen does not change.
          for (const turn of preTurns(status.pre)) {
            p.play(turn);
            expect(p.ready().pairs, label).toBe(ready.pairs);
            expect(p.ready().state, label).toBe(ready.state);
          }
          // The algorithm's own U and d turns too; its first turn that is not a U starts following.
          const steps = parseAlg(status.alg, status.frame).steps;
          let started = false;
          for (const step of steps) {
            p.play(step.turns);
            if (!started && step.turns.every((t) => t.face === 'D')) {
              expect(p.ready().pairs, label).toBe(ready.pairs);
              continue;
            }
            if (!started && p.kind !== 'done') {
              expect(p.following().candidates[0].pair, label).toBe(pair);
            }
            started = true;
            if (p.kind !== 'done') expect(p.kind, label).toBe('following');
          }
          expect(p.kind, label).toBe('done');
          expect(p.history, label).not.toContain('idle');
          expect(p.history, label).not.toContain('off');
        }
      }
    });
  }
});

/** The `n`th call (counted from 1) of randomCrossDone with this seed. */
function nthRandom(seed: number, n: number): CubeState {
  const random = seededRandom(seed);
  let s = SOLVED;
  for (let i = 0; i < n; i++) s = randomCrossDone(random);
  return s;
}

describe('U turns next to case 9', () => {
  const position = () => nthRandom(11, 677);

  it('is the functional test position: pair 0 case 12 with a U turn first, pair 1 case 9', () => {
    const pairs = recognizePairs(position())!;
    expect(asCase(pairs[0])).toMatchObject({ pre: 3 });
    expect(asCase(pairs[0]).f2lCase.number).toBe(12);
    expect(asCase(pairs[1]).f2lCase.number).toBe(9);
  });

  it("U' played as three U turns stays the same ready; then pair 0 is followed and goes in", () => {
    const p = new Player(position());
    const ready = p.ready();
    for (let i = 0; i < 3; i++) {
      p.play({ face: 'D', amount: 1 });
      expect(p.ready().pairs).toBe(ready.pairs);
    }
    const status = asCase(ready.pairs[0]);
    const steps = parseAlg(status.alg, status.frame).steps;
    p.play(steps[0].turns);
    expect(p.following().candidates[0].pair).toBe(0);
    insertPair(p, 0);
    expect(p.ready().pairs[0].kind).toBe('solved');
  });

  it("case 9's algorithm is followed from its R' and puts pair 1 in", () => {
    const p = new Player(position());
    const ready = p.ready();
    const status = asCase(ready.pairs[1]);
    const steps = parseAlg(status.alg, status.frame).steps;
    expect(status.alg.split(' ')[0]).toBe('d');
    p.play([...preTurns(status.pre), ...steps[0].turns]);
    expect(p.ready().pairs).toBe(ready.pairs);
    p.play(steps[1].turns);
    expect(p.following().candidates[0].pair).toBe(1);
    insertPair(p, 1);
    expect(p.ready().pairs[1].kind).toBe('solved');
  });
});

describe('starting with d (case 9)', () => {
  for (let pair = 0; pair < 4; pair++) {
    for (let a = 0; a < 4; a++) {
      it(`pair ${pair}, top turned ${a}: the pre and the d stay ready, the R' starts`, () => {
        const p = new Player(casePosition(pair, 9, a));
        const ready = p.ready();
        const status = asCase(ready.pairs[pair]);
        expect(status.alg).toBe("d R' U2 R d' R U R'");
        const steps = parseAlg(status.alg, status.frame).steps;
        expect(steps[0].turns[0].face).toBe('D'); // the cube reports d like a U turn
        p.play([...preTurns(status.pre), ...steps[0].turns]);
        expect(p.ready().pairs).toBe(ready.pairs);
        p.play(steps[1].turns);
        // The path is the U turn first (if any), then the algorithm: d and R' are done.
        expect(p.following().candidates[0]).toMatchObject({ pair, done: status.pre ? 3 : 2 });
        insertPair(p, pair);
        expect(p.kind).toBe('done');
      });
    }
  }
});

describe('a slip while the algorithm lifts a stuck piece', () => {
  it('stays following pair 0, and the algorithm still puts it in', () => {
    const p = new Player(nthRandom(77, 1));
    expect(p.ready().suggested).toBe(0);
    // D' F D' F' in our faces: on pair 0's path.
    p.play([
      { face: 'D', amount: 3 },
      { face: 'F', amount: 1 },
      { face: 'D', amount: 3 },
      { face: 'F', amount: 3 },
    ]);
    const before = p.following();
    expect(before.candidates[0].pair).toBe(0);
    p.play({ face: 'D', amount: 3 }); // the wrong way
    const slipped = p.following();
    expect(slipped.candidates).toEqual(before.candidates);
    expect(slipped.offPath).toHaveLength(1);
    p.play({ face: 'D', amount: 2 });
    expect(p.following().offPath).toEqual([]);
    insertPair(p, 0);
    expect(p.history).not.toContain('off');
  });
});

describe('taking out a stuck piece', () => {
  /** The first stuck pair's slot holding its piece, and R U R' there. */
  const takeOut = (pairs: PairStatus[]) => {
    const stuck = pairs.find((x) => x.kind === 'stuck');
    if (!stuck || stuck.kind !== 'stuck') throw new Error('no stuck pair');
    return turnsOf("R U R'", pairFrame(stuck.corner ?? stuck.edge!));
  };

  it("every pair stuck: R U R' in a stuck slot gives a new ready with a case", () => {
    const p = new Player(nthRandom(7, 6));
    const ready = p.ready();
    expect(ready.suggested).toBeNull();
    expect(ready.pairs.every((x) => x.kind !== 'case')).toBe(true);
    p.play(takeOut(ready.pairs));
    const next = p.ready();
    expect(next.pairs).not.toBe(ready.pairs);
    expect(next.suggested).not.toBeNull();
    insertPair(p, next.suggested!);
    expect(['ready', 'done']).toContain(p.kind);
  });

  it('from off, taking a stuck piece out recognizes again', () => {
    const p = new Player(nthRandom(7, 6));
    const pairs = p.ready().pairs;
    // Six off-path turns that keep every piece stuck and the cross done would be rare; go off
    // with turns that break the cross, then undo them: still off.
    const off = parseOurs('R D R D R D');
    p.play(off);
    expect(p.kind).toBe('off');
    p.play(invertTurns(off));
    expect(p.kind).toBe('off');
    p.play(takeOut(pairs));
    expect(p.kind).toBe('ready');
    expect(p.ready().suggested).not.toBeNull();
  });

  it('while another pair is a case, taking a stuck piece out recognizes again', () => {
    let checked = 0;
    const random = seededRandom(20);
    for (let i = 0; i < 2000 && checked < 10; i++) {
      const s = randomCrossDone(random);
      const pairs = recognizePairs(s)!;
      if (!pairs.some((x) => x.kind === 'case') || !pairs.some((x) => x.kind === 'stuck')) continue;
      const p = new Player(s);
      const turns = takeOut(pairs);
      // Only when the take-out frees a stuck pair (its other piece may be stuck elsewhere), and
      // does not happen to land on a case's path.
      const after = applyTurns(s, turns);
      const freed = pairs.some(
        (x) => x.kind === 'stuck' && recognizePairs(after)![x.pair].kind !== 'stuck',
      );
      p.play(turns);
      if (!freed || p.kind === 'following') continue;
      expect(p.kind).toBe('ready');
      expect(p.ready().pairs).not.toBe(pairs);
      expect(p.ready().offPath).toEqual([]);
      checked++;
    }
    expect(checked).toBe(10);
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
  it(`goes off after more than ${F2L_OFF_AFTER_UNDO_TURNS} undo turns, and back when the cross returns`, () => {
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
      // Undoing to the middle of the algorithm (cross still broken) does not bring it back.
      p.play(invertTurns(OFF_TURNS));
      expect(p.kind).toBe('off');
      expect(p.state).toEqual(before);
      // Back to where the pairs were recognized. The cross was broken for more than 6 turns
      // in a row, so the helper starts fresh as soon as it is done again.
      p.play(invertTurns(started));
      expect(crossDone(p.state)).toBe(true);
      expect(p.kind).toBe('ready');
      // Insert any pair, its algorithm shown from that recognized position.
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

/** Face-turn text such as "F R U' B L2" (our faces) as turns. */
const turnsText = (text: string): FaceTurn[] =>
  text.split(' ').map((x) => ({
    face: x[0] as FaceTurn['face'],
    amount: x.endsWith("'") ? 3 : x.endsWith('2') ? 2 : 1,
  }));

describe('starting over from off', () => {
  const SCRAMBLE = "F R U' B L2 D F' R2 U L' B2";

  it('abandon and scramble: undoing the scramble recognizes again when the cross is back', () => {
    const start = casePosition(1, 14, 0);
    const p = new Player(start);
    expect(asCase(p.ready().pairs[1]).f2lCase.number).toBe(14);
    p.play(turnsText(SCRAMBLE));
    expect(p.history).toContain('off');
    expect(p.kind).toBe('off');
    const undo = invertTurns(turnsText(SCRAMBLE));
    for (const turn of undo) {
      p.play(turn);
      if (crossDone(p.state)) {
        expect(p.kind).toBe('ready');
        break;
      }
      expect(p.kind).toBe('off');
    }
    expect(p.ready().pairs[1].kind).toBe('case');
    expect(asCase(p.ready().pairs[1]).f2lCase.number).toBe(14);
  });

  it('abandon during the first pair, scramble 20 turns, solve a new cross: ready again', () => {
    const random = seededRandom(42);
    let checked = 0;
    for (let n = 0; n < 5000 && checked < 5; n++) {
      const s = randomCrossDone(random);
      const pairs = recognizePairs(s)!;
      if (pairs.some((x) => x.kind !== 'case')) continue; // no pair solved, none stuck
      const p = new Player(s);
      startSuggested(p);
      // 20 random face turns (never two of the same face in a row).
      const faces = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
      const scramble: FaceTurn[] = [];
      while (scramble.length < 20) {
        const face = faces[Math.floor(random() * 6)];
        if (scramble.length > 0 && scramble[scramble.length - 1].face === face) continue;
        scramble.push({ face, amount: (1 + Math.floor(random() * 3)) as 1 | 2 | 3 });
      }
      // Only scrambles that break the cross for good (a cross done again partway through would
      // restart the count of broken turns).
      let crossSeen = false;
      scramble.reduce((x, t) => {
        const y = applyTurn(x, t);
        if (crossDone(y)) crossSeen = true;
        return y;
      }, p.state);
      if (crossSeen) continue;
      p.play(scramble);
      expect(p.kind).toBe('off');
      // Solve a new cross: undo everything back to where the cross is done.
      for (const turn of invertTurns(p.played)) {
        p.play(turn);
        if (crossDone(p.state)) break;
      }
      expect(['ready', 'done']).toContain(p.kind);
      checked++;
    }
    expect(checked).toBe(5);
  });

  it(`a cross broken for fewer than ${F2L_RESTART_AFTER_BROKEN_TURNS} turns keeps it off`, () => {
    let checked = 0;
    for (const s of twoCasePositions(43, 20)) {
      const p = new Player(s);
      startSuggested(p);
      p.play(offTurnsAfter(p.lastPlayed!));
      expect(p.kind).toBe('off');
      // Own-way inserts in a slot that don't put a pair in.
      for (const alg of ["R U R'", "R U2 R' U' R U R'"]) {
        for (let slot = 0; slot < 4; slot++) {
          const turns = turnsOf(alg, pairFrame(slot));
          const before = p.tracker;
          if (before.kind !== 'off') break;
          const after = applyTurns(p.state, turns);
          const wentIn = before.pairs.some((x) => x.kind !== 'solved' && pairSolved(after, x.pair));
          const stuckOut = before.pairs.some((x) => {
            if (x.kind !== 'stuck') return false;
            const now = recognizePairs(after);
            return now !== null && JSON.stringify(now[x.pair]) !== JSON.stringify(x);
          });
          if (wentIn || stuckOut || f2lDone(after)) continue;
          p.play(turns);
          expect(p.kind).toBe('off');
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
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
  it('solves 200 random cross-done positions to done, driven by what the tracker shows', () => {
    const random = seededRandom(19);
    for (let i = 0; i < 200; i++) {
      const p = new Player(randomCrossDone(random));
      for (let guard = 0; guard < 400 && p.kind !== 'done'; guard++) {
        const t = p.tracker;
        if (t.kind === 'following') {
          playNext(p, t.candidates[0].pair);
        } else if (t.kind === 'ready' && t.suggested !== null) {
          playNext(p, t.suggested);
        } else if (t.kind === 'ready') {
          // Nothing to suggest: take the first stuck pair's pieces out of the slots the tracker
          // names (corner slot, then edge slot), one R U R' each, until the pairs change.
          if (t.offPath.length > 0) throw new Error('stuck pieces taken out, still the same ready');
          const stuck = t.pairs.find((x) => x.kind === 'stuck');
          if (!stuck || stuck.kind !== 'stuck') throw new Error('no stuck pair');
          const slots = [stuck.corner, stuck.edge].filter((x): x is number => x !== null);
          for (const slot of new Set(slots)) {
            if (p.kind !== 'ready' || p.ready().pairs !== t.pairs) break; // recognized again
            p.play(turnsOf("R U R'", pairFrame(slot)));
          }
        } else {
          throw new Error(`unexpected ${t.kind}`);
        }
      }
      expect(p.kind).toBe('done');
      expect(p.history).not.toContain('off');
      expect(p.history).not.toContain('idle');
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

describe('a pause (f2lPause)', () => {
  it('from off with the cross done starts fresh, as startF2lTracker would', () => {
    const p = new Player(twoCasePositions(50, 1)[0]);
    // Off with the cross done: own-way R U R' in slots, 9 off-path turns.
    p.play(turnsOf("R U R'", pairFrame(0)));
    p.play(turnsOf("R U R'", pairFrame(2)));
    p.play(turnsOf("R U R'", pairFrame(0)));
    expect(p.kind).toBe('off');
    expect(crossDone(p.state)).toBe(true);
    const resumed = f2lPause(p.tracker, p.state);
    expect(resumed).toEqual(startF2lTracker(p.state));
    expect(resumed.kind).toBe('ready');
  });

  it('from off with the cross broken starts fresh too: idle', () => {
    const p = new Player(twoCasePositions(51, 1)[0]);
    startSuggested(p);
    p.play(offTurnsAfter(p.lastPlayed!));
    expect(p.kind).toBe('off');
    expect(crossDone(p.state)).toBe(false);
    expect(f2lPause(p.tracker, p.state)).toEqual({ kind: 'idle' });
  });

  it('from ready, following, idle and done returns the same tracker', () => {
    const p = new Player(twoCasePositions(52, 1)[0]);
    expect(f2lPause(p.tracker, p.state)).toBe(p.tracker);
    startSuggested(p);
    expect(p.kind).toBe('following');
    expect(f2lPause(p.tracker, p.state)).toBe(p.tracker);
    const idle = startF2lTracker(applyAlg(SOLVED, 'R'));
    expect(f2lPause(idle, applyAlg(SOLVED, 'R'))).toBe(idle);
    const done = startF2lTracker(SOLVED);
    expect(f2lPause(done, SOLVED)).toBe(done);
  });
});

describe('taking a piece out', () => {
  /** Positions where every unsolved pair is stuck, with (or without) a U turn before the insert. */
  function stuckPositions(seed: number, count: number, withPre: boolean): CubeState[] {
    const random = seededRandom(seed);
    const out: CubeState[] = [];
    while (out.length < count) {
      const s = randomCrossDone(random);
      const t = startF2lTracker(s);
      if (t.kind === 'ready' && t.takeOut !== null && (t.takeOut.pre !== 0) === withPre)
        out.push(s);
    }
    return out;
  }
  /** A half turn as two quarter turns, as the cube may report it. */
  const quarters = (turns: FaceTurn[]): FaceTurn[] =>
    turns.flatMap((t): FaceTurn[] =>
      t.amount === 2 ? [1, 2].map(() => ({ face: t.face, amount: 1 })) : [t],
    );

  for (const withPre of [false, true]) {
    it(`doing the shown insert ${withPre ? 'with' : 'without'} a U turn first suggests next`, () => {
      let halfTurns = 0;
      for (const s of stuckPositions(60, 40, withPre)) {
        const { takeOut, pairs, suggested } = new Player(s).ready();
        expect(suggested).toBeNull();
        const { slot, next, frame, pre, alg } = takeOut!;
        expect(frame).toBe(pairFrame(slot));
        const turns = [...D(pre), ...turnsOf(alg, frame)];
        if (turns.some((t) => t.amount === 2)) halfTurns++;
        for (const reported of [turns, quarters(turns)]) {
          const p = new Player(s);
          p.play(reported.slice(0, -1));
          // The panel stays the same until the insert is finished.
          expect(p.ready().pairs).toEqual(pairs);
          expect(p.ready().takeOut).toEqual(takeOut);
          p.play(reported.slice(-1));
          expect(p.ready().suggested).toBe(next);
          expect(p.ready().takeOut).toBeNull();
          expect(p.ready().offPath).toEqual([]);
        }
      }
      expect(halfTurns).toBeGreaterThan(0);
    });
  }

  it('is null when a pair is a case', () => {
    expect(new Player(casePosition(0, 1, 0)).ready().takeOut).toBeNull();
  });
});
