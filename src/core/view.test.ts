import { describe, expect, it } from 'vitest';
import { ALGORITHMS, F2L_CASES } from './algorithms';
import { lastLayerSides, lastLayerTop } from './cases';
import { SOLVED, applyTurn, type Face } from './cube';
import { CROSS_HOLD } from './cross';
import { pairFrame, recognizePairs } from './f2l';
import { D, applyTurns, casePosition, turnsOf } from './f2l.fixture';
import { LL_FRAMES, turnU } from './moves';
import { caseState, f2lMask, heldStickers, type View } from './view';

const nine = <T>(value: T): T[] => Array<T>(9).fill(value);
const count = (mask: View<boolean>) =>
  [...mask.top, ...mask.front, ...mask.right].filter(Boolean).length;

describe('heldStickers', () => {
  it('shows yellow on top and the right sides of a solved cube in every hold', () => {
    const rights: [Face, Face][] = [
      ['F', 'L'],
      ['L', 'B'],
      ['B', 'R'],
      ['R', 'F'],
    ];
    LL_FRAMES.forEach((frame, i) => {
      const [front, right] = rights[i];
      expect(heldStickers(SOLVED, frame)).toEqual({
        top: nine('D'),
        front: nine(front),
        right: nine(right),
      });
    });
    expect(heldStickers(SOLVED, CROSS_HOLD).front).toEqual(nine('F'));
  });

  it('agrees with the case recognition for every last-layer case in every hold', () => {
    expect(ALGORITHMS).toHaveLength(31);
    for (const algorithm of ALGORITHMS) {
      const state = caseState({ pre: 0, alg: algorithm.alg, frame: LL_FRAMES[0] });
      for (const frame of LL_FRAMES) {
        const seen = heldStickers(state, frame);
        const [front, right] = lastLayerSides(state, frame.F);
        expect(seen.top, algorithm.name).toEqual(lastLayerTop(state, frame.F));
        expect(seen.front.slice(0, 3), algorithm.name).toEqual(front);
        expect(seen.right.slice(0, 3), algorithm.name).toEqual(right);
      }
    }
  });

  it('moves the right stickers when you turn R, U and F', () => {
    const frame = LL_FRAMES[0]; // yellow up, green front, orange right
    const after = (alg: string) => heldStickers(applyTurns(SOLVED, turnsOf(alg, frame)), frame);
    const rows = (a: Face[], b: Face[], c: Face[]) => [...a, ...b, ...c];
    // R: the front's right column goes up, and the bottom's comes to the front.
    const r = after('R');
    expect(r.top).toEqual(rows(['D', 'D', 'F'], ['D', 'D', 'F'], ['D', 'D', 'F']));
    expect(r.front).toEqual(rows(['F', 'F', 'U'], ['F', 'F', 'U'], ['F', 'F', 'U']));
    expect(r.right).toEqual(nine('L'));
    // U: the right's top row comes to the front, and the back's to the right.
    const u = after('U');
    expect(u.top).toEqual(nine('D'));
    expect(u.front).toEqual(rows(['L', 'L', 'L'], ['F', 'F', 'F'], ['F', 'F', 'F']));
    expect(u.right).toEqual(rows(['B', 'B', 'B'], ['L', 'L', 'L'], ['L', 'L', 'L']));
    // F: the left's stickers go to the top's front row, and the top's to the right's first column.
    const f = after('F');
    expect(f.top).toEqual(rows(['D', 'D', 'D'], ['D', 'D', 'D'], ['R', 'R', 'R']));
    expect(f.front).toEqual(nine('F'));
    expect(f.right).toEqual(rows(['D', 'L', 'L'], ['D', 'L', 'L'], ['D', 'L', 'L']));
  });
});

describe('f2lMask', () => {
  it('colors the centers, the cross and the pair when they are home', () => {
    // Held with the pair's slot at the front-right.
    const mask = f2lMask(SOLVED, pairFrame(1), [1]);
    const [o, X] = [false, true];
    expect(mask).toEqual({
      top: [o, o, o, o, X, o, o, o, o],
      front: [o, o, o, o, X, X, o, X, X],
      right: [o, o, o, X, X, o, X, X, o],
    });
  });

  it('colors the pieces of the pair wherever they are, for every case', () => {
    for (let pair = 0; pair < 4; pair++) {
      const frame = pairFrame(pair);
      const colors = [frame.F, frame.R];
      for (const { number } of F2L_CASES) {
        const state = casePosition(pair, number, 0);
        const seen = heldStickers(state, frame);
        const without = f2lMask(state, frame, []);
        const mask = f2lMask(state, frame, [pair]);
        const added = (['top', 'front', 'right'] as const).flatMap((side) =>
          mask[side].flatMap((on, i) => (on && !without[side][i] ? [seen[side][i]] : [])),
        );
        const label = `pair ${pair} case ${number}`;
        // A corner and an edge have 5 stickers: white, and each of the two colors twice at most.
        expect(added.length, label).toBeGreaterThan(0);
        expect(added.filter((c) => c === 'U').length, label).toBeLessThanOrEqual(1);
        for (const color of colors) {
          expect(added.filter((c) => c === color).length, label).toBeLessThanOrEqual(2);
        }
        expect(
          added.every((c) => c === 'U' || colors.includes(c)),
          label,
        ).toBe(true);
      }
    }
  });

  it('adds up the pairs', () => {
    const frame = pairFrame(0);
    expect(count(f2lMask(SOLVED, frame, []))).toBe(3 + 2);
    // Pair 0 is at the front-right; pair 1 shows a corner and an edge sticker beside it.
    expect(count(f2lMask(SOLVED, frame, [0]))).toBe(3 + 2 + 4);
    expect(count(f2lMask(SOLVED, frame, [0, 1, 2, 3]))).toBe(3 + 2 + 4 + 2 + 2);
  });
});

describe('caseState', () => {
  it('gives back each of the 41 F2L cases, in every slot and with every first U turn', () => {
    for (let pair = 0; pair < 4; pair++) {
      for (const f2lCase of F2L_CASES) {
        for (let a = 0; a < 4; a++) {
          const label = `pair ${pair} case ${f2lCase.number} a ${a}`;
          const position = applyTurns(casePosition(pair, f2lCase.number, 0), D(a));
          const status = recognizePairs(position)![pair];
          if (status.kind !== 'case') throw new Error(label);
          const again = recognizePairs(caseState(status))![pair];
          // Cases 37 to 41 have nothing on top, so their first U turn doesn't matter.
          expect(again, label).toEqual(status);
        }
      }
    }
  });

  it('undoes the U turn too', () => {
    const frame = LL_FRAMES[2];
    const state = caseState({ pre: 1, alg: "R U R'", frame });
    const solved = turnsOf("R U R'", frame).reduce(applyTurn, turnU(state, 1));
    expect(solved).toEqual(SOLVED);
  });
});
