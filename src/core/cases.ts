/**
 * Naming the OLL and PLL case from the top-layer stickers, the way a cuber does, and working
 * out how to hold the cube and which U turn comes first (docs/TECH.md section 3.4, spec
 * docs/specs/v0.3-case-recognition.md).
 *
 * Colors are our model's face letters: D is yellow. You hold yellow on top, so your top layer is
 * our D layer, seen upside down compared with our model.
 */

import { applyTurn, isSolved, toFacelets, type CubeState, type Face, type FaceTurn } from './cube';
import { type Algorithm, type Step } from './algorithms';
import { LL_FRAMES, parseAlg, type Frame } from './moves';
import { f2lDone, ollDone } from './stages';

/** The three top-layer stickers on one side, left to right as you look straight at it. */
export type Side = readonly [Face, Face, Face];

/** The sides in the order you meet them turning right from the front: green, orange, blue, red. */
const CYCLE: readonly Face[] = ['F', 'L', 'B', 'R'];
const FACE_START: Record<Face, number> = { U: 0, R: 9, F: 18, D: 27, L: 36, B: 45 };
const YELLOW: Face = 'D';

function cycleFrom(front: Face): Face[] {
  const i = CYCLE.indexOf(front);
  if (i < 0) throw new Error(`Not a side face: ${front}`);
  return [0, 1, 2, 3].map((k) => CYCLE[(i + k) % 4]);
}

/** The 4 sides of the top layer in the order front, right, back, left. */
export function lastLayerSides(state: CubeState, front: Face): Side[] {
  const stickers = toFacelets(state);
  return cycleFrom(front).map((face) => {
    const s = FACE_START[face];
    return [stickers[s + 8], stickers[s + 7], stickers[s + 6]] as unknown as Side;
  });
}

/** The 9 top stickers, back row to front row, each left to right, seen from above. */
export function lastLayerTop(state: CubeState, front: Face): Face[] {
  const steps = CYCLE.indexOf(front);
  if (steps < 0) throw new Error(`Not a side face: ${front}`);
  const stickers = toFacelets(state);
  let picture = [8, 7, 6, 5, 4, 3, 2, 1, 0].map((i) => stickers[FACE_START.D + i] as Face);
  for (let step = 0; step < steps; step++) {
    picture = picture.map((_, i) => {
      const r = Math.floor(i / 3), c = i % 3; // prettier-ignore
      return picture[(2 - c) * 3 + r];
    });
  }
  return picture;
}

export type Recognition =
  { step: Step; name: string; why: string } | { step: 'solved' } | { step: 'aligned' };

/** Your U turns before an algorithm, in quarter turns clockwise (1 = U, 2 = U2, 3 = U'). */
export type Auf = 0 | 1 | 2 | 3;

/** `k` of your U turns, which are our D turns whichever way you hold the cube. */
function uTurns(state: CubeState, k: number): CubeState {
  return k % 4 === 0 ? state : applyTurn(state, { face: 'D', amount: (k % 4) as 1 | 2 | 3 });
}

/** The sides turned so that `sides[k]` becomes the front. */
const turned = (sides: Side[], k: number): Side[] => [0, 1, 2, 3].map((i) => sides[(i + k) % 4]);

const OPPOSITE_COLOR: Partial<Record<Face, Face>> = { F: 'B', B: 'F', L: 'R', R: 'L' };
const opposite = (a: Face, b: Face) => OPPOSITE_COLOR[a] === b;

const unknown = (step: Step): Recognition => ({ step, name: '?', why: 'Unknown case' });
const named = (step: Step, name: string, why: string): Recognition => ({ step, name, why });

function recognizeEdges(sides: Side[]): Recognition {
  const up = sides.map((s) => s[1] !== YELLOW);
  const count = up.filter(Boolean).length;
  if (count === 0) return named('oll-edges', 'Dot', 'No yellow edges on top: Dot');
  if (count === 2) {
    return up[0] === up[2]
      ? named('oll-edges', 'Line', 'Two opposite yellow edges: Line')
      : named('oll-edges', 'L', 'Two yellow edges next to each other: L');
  }
  return unknown('oll-edges');
}

/** Corner i sits between side i (its right end) and side i + 1 (its left end). */
const cornerUp = (sides: Side[], i: number) =>
  sides[i][2] !== YELLOW && sides[(i + 1) % 4][0] !== YELLOW;

function recognizeCorners(sides: Side[]): Recognition {
  const step = 'oll-corners';
  const up = [0, 1, 2, 3].map((i) => cornerUp(sides, i));
  const count = up.filter(Boolean).length;
  const twoYellow = (s: Side) => s[0] === YELLOW && s[2] === YELLOW;
  if (count === 0) {
    if (
      (twoYellow(sides[0]) && twoYellow(sides[2])) ||
      (twoYellow(sides[1]) && twoYellow(sides[3]))
    )
      return named(step, 'H', 'No yellow corners; yellow pairs on two opposite sides: H');
    return named(step, 'Pi', 'No yellow corners; one side shows two yellows: Pi');
  }
  if (count === 1) {
    // Turn so the yellow-up corner is front-left: corner 3 (between left and front).
    const k = (up.indexOf(true) + 1) % 4;
    const [front] = turned(sides, k);
    return front[2] === YELLOW
      ? named(step, 'Sune', 'One yellow corner; the front-right yellow faces you: Sune')
      : named(step, 'Antisune', 'One yellow corner; the front-right yellow faces right: Antisune');
  }
  if (count === 2) {
    if (up[0] === up[2]) return named(step, 'L', 'Two yellow corners, diagonal: L (bowtie)');
    // Corners i and i + 1 are up; they share side i + 1, and side i + 3 is opposite them.
    const i = [0, 1, 2, 3].find((j) => up[j] && up[(j + 1) % 4]) ?? 0;
    return twoYellow(sides[(i + 3) % 4])
      ? named(step, 'U', 'Two yellow corners side by side, headlights opposite: U')
      : named(step, 'T', 'Two yellow corners side by side, no headlights: T');
  }
  return unknown(step);
}

const headlights = (s: Side) => s[0] === s[2];
const bar = (s: Side) => s[0] === s[1] && s[1] === s[2];
const blockLeft = (s: Side) => s[0] === s[1];
const blockRight = (s: Side) => s[1] === s[2];

function recognizePll(sides: Side[]): Recognition {
  const step = 'pll';
  const lights = sides.map(headlights);
  const lightCount = lights.filter(Boolean).length;

  if (lightCount === 4) {
    const bars = sides.map(bar);
    if (bars.filter(Boolean).length === 1) {
      // Turn so the bar is at the back.
      const [front, right, , left] = turned(sides, (bars.indexOf(true) + 2) % 4);
      if (front[1] === right[0])
        return named(step, 'Ua', 'Corners solved, one solved side; front edge goes right: Ua');
      if (front[1] === left[0])
        return named(step, 'Ub', 'Corners solved, one solved side; front edge goes left: Ub');
      return unknown(step);
    }
    if (bars.every((b) => !b)) {
      return sides.every((s) => opposite(s[1], s[0]))
        ? named(step, 'H', 'Corners solved, every edge opposite: H')
        : named(step, 'Z', 'Corners solved, edges swapped with neighbours: Z');
    }
    return unknown(step);
  }

  if (lightCount === 1) {
    // Turn so the headlights are on the left.
    const [front, right, back, left] = turned(sides, (lights.indexOf(true) + 1) % 4);
    const fl = blockLeft(front), fr = blockRight(front); // prettier-ignore
    const rl = blockLeft(right), rr = blockRight(right); // prettier-ignore
    const bl = blockLeft(back), br = blockRight(back); // prettier-ignore
    if (bar(left)) {
      if (fl) return named(step, 'Ja', 'Bar with a block next to it in front: Ja');
      if (br) return named(step, 'Jb', 'Bar with a block next to it at the back: Jb');
      if (!fl && !fr && !rl && !rr && !bl && !br)
        return named(step, 'F', 'Bar, no other blocks: F');
      return unknown(step);
    }
    if (opposite(left[1], left[0])) {
      if (fl && br) return named(step, 'T', 'Headlights with opposite edge, blocks beside them: T');
      if (rr)
        return named(
          step,
          'Gb',
          "Headlights with opposite edge, block on the far side's right: Gb",
        );
      if (rl)
        return named(step, 'Gd', "Headlights with opposite edge, block on the far side's left: Gd");
      return unknown(step);
    }
    if (fr && rl) return named(step, 'Aa', 'Headlights, and a 2x2 block at the front-right: Aa');
    if (rr && bl) return named(step, 'Ab', 'Headlights, and a 2x2 block at the back-right: Ab');
    if (fl) return named(step, 'Ra', 'Headlights, block beside them in front: Ra');
    if (br) return named(step, 'Rb', 'Headlights, block beside them at the back: Rb');
    if (fr) return named(step, 'Ga', "Headlights, block at the front's far end: Ga");
    if (bl) return named(step, 'Gc', "Headlights, block at the back's far end: Gc");
    return unknown(step);
  }

  if (lightCount === 0) {
    const lefts = sides.map(blockLeft);
    const rights = sides.map(blockRight);
    const blocks = lefts.filter(Boolean).length + rights.filter(Boolean).length;
    if (blocks === 0) return named(step, 'E', 'No headlights, no blocks: E');
    if (blocks === 4 && rights.every(Boolean))
      return named(step, 'Na', 'No headlights, four blocks on the right: Na');
    if (blocks === 4 && lefts.every(Boolean))
      return named(step, 'Nb', 'No headlights, four blocks on the left: Nb');
    if (blocks === 2) {
      // The corner each block touches: a block at side i's right end touches corner i, one at
      // its left end touches corner i - 1.
      const corners = [
        ...rights.flatMap((b, i) => (b ? [i] : [])),
        ...lefts.flatMap((b, i) => (b ? [(i + 3) % 4] : [])),
      ];
      if (corners[0] === corners[1])
        return named(step, 'V', 'No headlights, two blocks meeting at a corner: V');
      if ((corners[0] + 2) % 4 === corners[1])
        return named(step, 'Y', 'No headlights, two blocks at opposite corners: Y');
    }
    return unknown(step);
  }

  return unknown(step);
}

/** Name the case once F2L is done; null before that. */
export function recognize(state: CubeState): Recognition | null {
  if (!f2lDone(state)) return null;
  const sides = lastLayerSides(state, 'F');
  if (sides.some((s) => s[1] === YELLOW)) return recognizeEdges(sides);
  if (!ollDone(state)) return recognizeCorners(sides);
  if (isSolved(state)) return { step: 'solved' };
  if ([1, 2, 3].some((k) => isSolved(uTurns(state, k)))) return { step: 'aligned' };
  return recognizePll(sides);
}

function reachesGoal(state: CubeState, step: Step): boolean {
  if (step === 'oll-edges') return state.eo.slice(4, 8).every((x) => x === 0);
  if (step === 'oll-corners') return ollDone(state);
  return [0, 1, 2, 3].some((k) => isSolved(uTurns(state, k)));
}

const algTurns = (algorithm: Algorithm, frame: Frame): FaceTurn[] =>
  parseAlg(algorithm.alg, frame).steps.flatMap((s) => s.turns);

/** The U turns to do before the algorithm in `frame` so that it reaches its step's goal. */
export function preAuf(state: CubeState, algorithm: Algorithm, frame: Frame): Auf | null {
  const turns = algTurns(algorithm, frame);
  for (const k of [0, 1, 3, 2] as const) {
    if (reachesGoal(turns.reduce(applyTurn, uTurns(state, k)), algorithm.step)) return k;
  }
  return null;
}

/**
 * How to hold the cube and the first U turn. With a known frame (you just did an algorithm
 * held that way) keep it and say which U turn comes first; without, pick the first yellow-up
 * hold that needs no U turn.
 */
export function holdAdvice(
  state: CubeState,
  algorithm: Algorithm,
  knownFrame: Frame | null,
): { frame: Frame; auf: Auf } {
  if (knownFrame) {
    const auf = preAuf(state, algorithm, knownFrame);
    if (auf === null) throw new Error(`${algorithm.name} does not fit this position`);
    return { frame: knownFrame, auf };
  }
  for (const frame of LL_FRAMES) {
    if (preAuf(state, algorithm, frame) === 0) return { frame, auf: 0 };
  }
  throw new Error(`${algorithm.name} does not fit this position`);
}

/** When the last layer only needs a U turn, the U turn that solves the cube; otherwise null. */
export function finalAuf(state: CubeState): Auf | null {
  if (recognize(state)?.step !== 'aligned') return null;
  return ([1, 2, 3] as const).find((k) => isSolved(uTurns(state, k))) ?? null;
}
