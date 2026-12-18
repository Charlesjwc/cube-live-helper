import { describe, expect, it } from 'vitest';
import { FACES, SOLVED, applyTurn, formatFaceTurn, sameState, type FaceTurn } from './cube';
import * as known from './knownSolve.fixture';
import {
  COLOR_NAMES,
  LL_FRAMES,
  invertTurns,
  parseAlg,
  rotateFrame,
  simplifyTurns,
  userTurnText,
  type Frame,
} from './moves';

const GREEN = LL_FRAMES[0];
const IDENTITY: Frame = { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' };
const t = (face: FaceTurn['face'], amount: 1 | 2 | 3): FaceTurn => ({ face, amount });

/** All turns of an algorithm in a frame, written in our notation. */
const turnsText = (alg: string, frame: Frame = GREEN) =>
  parseAlg(alg, frame)
    .steps.flatMap((s) => s.turns)
    .map(formatFaceTurn)
    .join(' ');

/** Turn a sequence written in our notation into FaceTurns. */
const turns = (text: string): FaceTurn[] =>
  text
    .split(' ')
    .filter(Boolean)
    .map((tok) => parseAlg(tok, IDENTITY).steps[0].turns[0]);

describe('frames', () => {
  it('holds yellow up, green front as in the spec', () => {
    expect(GREEN).toEqual({ U: 'D', D: 'U', F: 'F', B: 'B', R: 'L', L: 'R' });
  });

  it('lists green, orange, blue, red in front, all with yellow up', () => {
    expect(LL_FRAMES.map((f) => f.F)).toEqual(['F', 'L', 'B', 'R']);
    for (const f of LL_FRAMES) {
      expect(f.U).toBe('D');
      expect(f.D).toBe('U');
    }
  });

  it('every frame uses each of our faces once', () => {
    for (const f of LL_FRAMES) expect(new Set(Object.values(f)).size).toBe(6);
  });

  it('with orange in front, red is at the back, blue on the right, green on the left', () => {
    expect(LL_FRAMES[1]).toEqual({ U: 'D', D: 'U', F: 'L', B: 'R', R: 'B', L: 'F' });
  });

  it('names the colors of our faces', () => {
    expect(COLOR_NAMES).toEqual({
      F: 'green',
      R: 'red',
      B: 'blue',
      L: 'orange',
      U: 'white',
      D: 'yellow',
    });
  });
});

describe('rotateFrame', () => {
  it.each(['x', 'y', 'z'] as const)('four quarter turns of %s give the frame back', (axis) => {
    for (const f of [...LL_FRAMES, IDENTITY]) {
      let r = f;
      for (let i = 0; i < 4; i++) r = rotateFrame(r, axis, 1);
      expect(r).toEqual(f);
    }
  });

  it.each(['x', 'y', 'z'] as const)('%s then its inverse gives the frame back', (axis) => {
    for (const f of LL_FRAMES) {
      expect(rotateFrame(rotateFrame(f, axis, 1), axis, -1)).toEqual(f);
      expect(rotateFrame(rotateFrame(f, axis, 2), axis, 2)).toEqual(f);
    }
  });

  it('takes amounts mod 4, negative or above 3', () => {
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(rotateFrame(GREEN, axis, -1)).toEqual(rotateFrame(GREEN, axis, 3));
      expect(rotateFrame(GREEN, axis, 5)).toEqual(rotateFrame(GREEN, axis, 1));
      expect(rotateFrame(GREEN, axis, 0)).toEqual(GREEN);
      expect(rotateFrame(GREEN, axis, -8)).toEqual(GREEN);
    }
  });

  it('x brings the front up, y the right to the front, z the top to the right', () => {
    expect(rotateFrame(IDENTITY, 'x', 1)).toMatchObject({ U: 'F', F: 'D', D: 'B', B: 'U' });
    expect(rotateFrame(IDENTITY, 'x', 1)).toMatchObject({ R: 'R', L: 'L' });
    expect(rotateFrame(IDENTITY, 'y', 1)).toMatchObject({ F: 'R', R: 'B', B: 'L', L: 'F' });
    expect(rotateFrame(IDENTITY, 'y', 1)).toMatchObject({ U: 'U', D: 'D' });
    expect(rotateFrame(IDENTITY, 'z', 1)).toMatchObject({ R: 'U', D: 'R', L: 'D', U: 'L' });
    expect(rotateFrame(IDENTITY, 'z', 1)).toMatchObject({ F: 'F', B: 'B' });
  });

  it('does not change the frame it is given', () => {
    const copy = { ...GREEN };
    rotateFrame(GREEN, 'x', 1);
    expect(GREEN).toEqual(copy);
  });
});

describe('parseAlg', () => {
  it('reads face turns in the green frame', () => {
    expect(turnsText('R')).toBe('L');
    expect(turnsText("U'")).toBe("D'");
    expect(turnsText('F2')).toBe('F2');
    expect(turnsText("B2'")).toBe('B2');
    expect(turnsText('L D')).toBe('R U');
  });

  it('reads r as one turn of our R and rotates the frame by x', () => {
    const { steps, endFrame } = parseAlg('r', GREEN);
    expect(steps).toEqual([{ text: 'r', turns: [t('R', 1)] }]);
    expect(endFrame).toEqual(rotateFrame(GREEN, 'x', 1));
  });

  it('reads M2 as our L2 and R2', () => {
    const { steps, endFrame } = parseAlg('M2', GREEN);
    expect(steps[0].turns).toEqual([t('L', 2), t('R', 2)]);
    expect(endFrame).toEqual(rotateFrame(GREEN, 'x', 2));
  });

  it('reads a rotation as no turns', () => {
    const { steps, endFrame } = parseAlg('x', GREEN);
    expect(steps).toEqual([{ text: 'x', turns: [] }]);
    expect(endFrame).toEqual(rotateFrame(GREEN, 'x', 1));
  });

  it("reads Rw2' like r2", () => {
    expect(parseAlg("Rw2'", GREEN).steps[0].turns).toEqual(parseAlg('r2', GREEN).steps[0].turns);
    expect(parseAlg("Rw2'", GREEN).endFrame).toEqual(parseAlg('r2', GREEN).endFrame);
  });

  it('reads every wide turn, both spellings, the same', () => {
    for (const face of FACES) {
      for (const suffix of ['', "'", '2', "2'"]) {
        const lower = parseAlg(face.toLowerCase() + suffix, GREEN);
        const w = parseAlg(face + 'w' + suffix, GREEN);
        expect(w.steps[0].turns).toEqual(lower.steps[0].turns);
        expect(w.endFrame).toEqual(lower.endFrame);
      }
    }
  });

  it('reads slices as two turns each', () => {
    expect(parseAlg('M', IDENTITY).steps[0].turns).toEqual([t('R', 1), t('L', 3)]);
    expect(parseAlg('E', IDENTITY).steps[0].turns).toEqual([t('U', 1), t('D', 3)]);
    expect(parseAlg('S', IDENTITY).steps[0].turns).toEqual([t('F', 3), t('B', 1)]);
    expect(parseAlg("M'", IDENTITY).steps[0].turns).toEqual([t('R', 3), t('L', 1)]);
  });

  it('keeps the written text of each token', () => {
    expect(parseAlg("R U2 M' x2 Rw", GREEN).steps.map((s) => s.text)).toEqual([
      'R',
      'U2',
      "M'",
      'x2',
      'Rw',
    ]);
  });

  it('ignores extra spaces', () => {
    expect(turnsText("  R   U  R' ")).toBe("L D L'");
  });

  it('reads an empty algorithm as nothing', () => {
    expect(parseAlg('', GREEN)).toEqual({ steps: [], endFrame: GREEN });
  });

  it.each(['R3', 'Q', 'R2x', 'rw', "R''", 'm', 'X', 'Uw3', '(R'])('throws on %s', (token) => {
    expect(() => parseAlg(`R ${token} U`, GREEN)).toThrow(token);
  });

  it('turns written in face turns only come out with U/D and R/L swapped in the green frame', () => {
    expect(turnsText("R U R' U R U2 R'")).toBe(known.OLL);
    expect(turnsText("R U R' U' R' F R2 U' R' U' R U R' F'")).toBe(known.PLL);
    expect(turnsText("R U R'")).toBe(known.F2L);
  });

  it('gives the same cube result for a wide turn as for the turn plus rotation it stands for', () => {
    // r = L x, M = R L' x', and so on: compare the reported turns and the end frame.
    const pairs: [string, string][] = [
      ['r', 'L x'],
      ["l'", "R' x"],
      ['u2', 'D2 y2'],
      ["d'", "U' y"],
      ['f', 'B z'],
      ['b', "F z'"],
      ['M', "R L' x'"],
      ['E2', 'U2 D2 y2'],
      ['S', "F' B z"],
    ];
    for (const frame of LL_FRAMES) {
      for (const [a, b] of pairs) {
        const pa = parseAlg(a, frame);
        const pb = parseAlg(b, frame);
        expect(pa.steps.flatMap((s) => s.turns)).toEqual(pb.steps.flatMap((s) => s.turns));
        expect(pa.endFrame).toEqual(pb.endFrame);
      }
    }
  });

  it('never produces a zero turn', () => {
    const { steps } = parseAlg("r2' M2' E' S2 u' b2 x' y2 z", GREEN);
    for (const turn of steps.flatMap((s) => s.turns)) expect([1, 2, 3]).toContain(turn.amount);
  });
});

describe('invertTurns', () => {
  it('reverses the order and the direction of each turn', () => {
    expect(invertTurns(turns("R U2 F'"))).toEqual(turns("F U2 R'"));
  });

  it('undoes the turns on the cube', () => {
    const seq = turns("R U F' D2 L B' U R2");
    const s = [...seq, ...invertTurns(seq)].reduce(applyTurn, SOLVED);
    expect(sameState(s, SOLVED)).toBe(true);
  });

  it('does not change its input', () => {
    const seq = turns('R U');
    invertTurns(seq);
    expect(seq).toEqual(turns('R U'));
  });
});

describe('simplifyTurns', () => {
  it.each([
    ['U U', 'U2'],
    ["U U'", ''],
    ["R U U' R'", ''],
    ['U2 U2', ''],
    ['U U U', "U'"],
    ["R U R'", "R U R'"],
    ["R U2 U2 R U'", "R2 U'"],
    ["F R U U' R' F'", ''],
    ['', ''],
    // Turns of opposite faces commute, so same-face turns merge across them.
    ["F L' R' L R", 'F'],
    ["L R L'", 'R'],
    ["U D U D'", 'U2'],
    ['R L R L', 'R2 L2'],
    ["R L2 R' L2", ''],
    ["R U L R'", "R U L R'"],
  ])('%s simplifies to "%s"', (input, output) => {
    expect(simplifyTurns(turns(input))).toEqual(turns(output));
  });

  it('keeps the cube result the same', () => {
    const seq = turns("R R U U U F F' L L' D2 D2 B L R L' D U D' B F'");
    const a = seq.reduce(applyTurn, SOLVED);
    const b = simplifyTurns(seq).reduce(applyTurn, SOLVED);
    expect(sameState(a, b)).toBe(true);
  });
});

describe('userTurnText', () => {
  it('writes our turns in your notation with green in front', () => {
    expect(userTurnText(t('L', 1), GREEN)).toBe('R');
    expect(userTurnText(t('D', 3), GREEN)).toBe("U'");
    expect(userTurnText(t('F', 2), GREEN)).toBe('F2');
  });

  it('writes our turns in your notation with orange in front', () => {
    expect(userTurnText(t('R', 1), LL_FRAMES[1])).toBe('B');
    expect(userTurnText(t('F', 1), LL_FRAMES[1])).toBe('L');
  });

  it('reads back to the same turn for every frame, face and amount', () => {
    for (const frame of LL_FRAMES) {
      for (const face of FACES) {
        for (const amount of [1, 2, 3] as const) {
          const turn = t(face, amount);
          expect(parseAlg(userTurnText(turn, frame), frame).steps[0].turns).toEqual([turn]);
        }
      }
    }
  });
});
