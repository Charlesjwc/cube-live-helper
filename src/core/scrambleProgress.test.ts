import { describe, expect, it } from 'vitest';
import {
  FACES,
  SOLVED,
  applyAlg,
  applyTurn,
  formatFaceTurn,
  parseFaceTurn,
  type FaceTurn,
} from './cube';
import { seededRandom } from './f2l.fixture';
import { OPPOSITE, invertTurns } from './moves';
import {
  scrambleSeen,
  scrambleTurn,
  startScramble,
  type ScrambleProgress,
} from './scrambleProgress';

const turnsOf = (alg: string) =>
  alg
    .split(' ')
    .filter(Boolean)
    .map((text) => parseFaceTurn(text)!);
const doTurns = (from: ScrambleProgress, turns: FaceTurn[]) =>
  turns.reduce((p, turn) => scrambleTurn(p, turn, applyTurn(p.cube, turn)), from);
/** The scramble started from solved, with these turns done. */
const after = (scramble: string, alg: string) =>
  doTurns(startScramble(scramble, SOLVED), turnsOf(alg));
/** "3 on", or "3 wrong R'" with the undo turns. */
const text = ({ done, kind, undo }: ScrambleProgress) =>
  [done, kind, ...undo.map(formatFaceTurn)].join(' ');

const random = seededRandom(12);
const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
/** 20 turns, never the same face twice in a row, nor three in a row on one axis. */
function randomScramble(): string {
  const turns: FaceTurn[] = [];
  while (turns.length < 20) {
    const face = pick(FACES);
    const [a, b] = [turns.at(-1)?.face, turns.at(-2)?.face];
    if (face === a || (a === OPPOSITE[face] && b === face)) continue;
    turns.push({ face, amount: pick([1, 2, 3] as const) });
  }
  return turns.map(formatFaceTurn).join(' ');
}

const SCRAMBLE = "R2 U F' L D2 B";

describe('following the scramble', () => {
  it('counts every turn of 100 scrambles, half turns done as two quarters in either direction', () => {
    for (let n = 0; n < 100; n++) {
      const scramble = randomScramble();
      let p = startScramble(scramble, SOLVED);
      turnsOf(scramble).forEach((turn, i) => {
        if (turn.amount === 2) {
          const quarter: FaceTurn = { face: turn.face, amount: pick([1, 3] as const) };
          p = doTurns(p, [quarter]);
          expect(text(p)).toBe(`${i} on`);
          p = doTurns(p, [quarter]);
        } else p = doTurns(p, [turn]);
        expect(text(p)).toBe(`${i + 1} on`);
      });
    }
  });

  it('allows two opposite sides in either order', () => {
    const scramble = "F L2 R' U";
    expect(text(after(scramble, "F R'"))).toBe('1 on');
    expect(text(after(scramble, "F R' L"))).toBe('1 on');
    expect(text(after(scramble, "F L R' L"))).toBe('3 on');
    expect(text(after(scramble, "F L R' L U"))).toBe('4 on');
  });

  it('goes back when you undo a turn', () => {
    expect(text(after(SCRAMBLE, "R2 U F' F"))).toBe('2 on');
  });

  it('gives the undo of a wrong turn, and goes on after it', () => {
    expect(text(after(SCRAMBLE, 'R2 U R'))).toBe("2 wrong R'");
    expect(text(after(SCRAMBLE, 'R2 U R B'))).toBe("2 wrong B' R'");
    expect(text(after(SCRAMBLE, "R2 U R B B'"))).toBe("2 wrong R'");
    expect(text(after(SCRAMBLE, "R2 U R R'"))).toBe('2 on');
    expect(text(after(SCRAMBLE, "R2 U R R' F'"))).toBe('3 on');
    // Halfway a half turn: back to there is enough.
    expect(text(after(SCRAMBLE, "R2 U F' L D F"))).toBe("4 wrong F'");
    expect(text(after(SCRAMBLE, "R2 U F' L D F F' D"))).toBe('5 on');
    // Also after the last turn.
    expect(text(after(SCRAMBLE, `${SCRAMBLE} U`))).toBe("6 wrong U'");
  });

  it('says nothing when the first turn is wrong', () => {
    expect(text(after(SCRAMBLE, 'U'))).toBe('0 wrong');
    expect(text(after(SCRAMBLE, 'R U'))).toBe('0 wrong');
    expect(text(after(SCRAMBLE, "U U' R2"))).toBe('1 on');
  });

  it('stops after more than 8 turns to undo, until the cube is solved or on the path', () => {
    const eight = turnsOf('F R F R F R F R');
    const p = doTurns(after(SCRAMBLE, 'R2 U'), eight);
    expect(p.undo).toHaveLength(8);
    const lost = doTurns(p, turnsOf('F'));
    expect(text(lost)).toBe('0 lost');
    expect(text(doTurns(lost, turnsOf('U')))).toBe('0 lost');
    const back = doTurns(lost, invertTurns([...eight, ...turnsOf('F')]));
    expect(text(back)).toBe('2 on');
    const solved = doTurns(back, invertTurns(turnsOf('R2 U')));
    expect(text(solved)).toBe('0 on');
    expect(text(doTurns(solved, turnsOf('R2')))).toBe('1 on');
  });

  it('starts from the cube as it is', () => {
    expect(text(startScramble(SCRAMBLE, applyAlg(SOLVED, 'R2 U')))).toBe('2 on');
    expect(text(startScramble(SCRAMBLE, applyAlg(SOLVED, 'F U R')))).toBe('0 lost');
  });

  it('finds its place when the cube is seen again', () => {
    const wrong = after(SCRAMBLE, 'R2 U R');
    expect(scrambleSeen(wrong, wrong.cube)).toBe(wrong);
    expect(text(scrambleSeen(wrong, applyAlg(SOLVED, "R2 U F' L D")))).toBe('0 lost');
    expect(text(scrambleSeen(wrong, applyAlg(SOLVED, "R2 U F' L")))).toBe('4 on');
    expect(text(scrambleSeen(wrong, SOLVED))).toBe('0 on');
    const half = after(SCRAMBLE, "R2 U F' L");
    expect(text(scrambleSeen(half, applyAlg(half.cube, 'D')))).toBe('4 on');
  });
});
