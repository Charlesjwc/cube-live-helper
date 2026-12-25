/**
 * Reading algorithms the way you hold the cube, and turning them into the face turns the cube
 * reports (docs/CUBE_LOGIC.md sections 2 and 5).
 *
 * Algorithms are written from your point of view: R is whatever face is on your right. The cube
 * reports turns by center color, which in our model are fixed faces (white U, green F, red R,
 * yellow D, orange L, blue B). A "frame" says, for each of your faces, which of our faces is
 * there. Wide turns, slices and rotations move the whole cube in your hands, so they change the
 * frame; the cube itself only ever reports plain face turns.
 */

import { FACES, applyTurn, type CubeState, type Face, type FaceTurn } from './cube';

/** For each of your faces (the letter in an algorithm), the center (our face) that is there. */
export type Frame = Readonly<Record<Face, Face>>;

type Axis = 'x' | 'y' | 'z';

/** The faces that one quarter turn of each axis moves: new[a] = old[b] for each [a, b]. */
const ROTATIONS: Record<Axis, readonly (readonly [Face, Face])[]> = {
  // x, like R: the front goes up.
  x: [
    ['U', 'F'],
    ['F', 'D'],
    ['D', 'B'],
    ['B', 'U'],
  ],
  // y, like U: the right comes to the front.
  y: [
    ['F', 'R'],
    ['R', 'B'],
    ['B', 'L'],
    ['L', 'F'],
  ],
  // z, like F: the top goes to the right.
  z: [
    ['R', 'U'],
    ['D', 'R'],
    ['L', 'D'],
    ['U', 'L'],
  ],
};

const mod4 = (n: number) => ((n % 4) + 4) % 4;

/** Turn the whole cube in your hands by `amount` quarter turns (negative allowed). */
export function rotateFrame(frame: Frame, axis: Axis, amount: number): Frame {
  let current: Record<Face, Face> = { ...frame };
  for (let i = 0; i < mod4(amount); i++) {
    const next = { ...current };
    for (const [to, from] of ROTATIONS[axis]) next[to] = current[from];
    current = next;
  }
  return current;
}

const GREEN_FRONT: Frame = { U: 'D', D: 'U', F: 'F', B: 'B', R: 'L', L: 'R' };

/** The 4 ways to hold the cube with yellow up: green, orange, blue, then red in front. */
export const LL_FRAMES: readonly Frame[] = [0, 1, 2, 3].map((k) =>
  rotateFrame(GREEN_FRONT, 'y', k),
);

/** The color of each of our faces, for the screen ("Front: red"). */
export const COLOR_NAMES: Record<Face, string> = {
  F: 'green',
  R: 'red',
  B: 'blue',
  L: 'orange',
  U: 'white',
  D: 'yellow',
};

/** One written token, such as `M2`, and the face turns the cube reports for it. */
export interface AlgStep {
  text: string;
  turns: FaceTurn[];
}

/** The face across the cube. Turns of opposite faces can be done in either order. */
export const OPPOSITE: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

/** The axis each face turns around, and whether it turns the same way as that axis (+1) or not. */
const FACE_AXIS: Record<Face, readonly [Axis, 1 | -1]> = {
  R: ['x', 1],
  L: ['x', -1],
  U: ['y', 1],
  D: ['y', -1],
  F: ['z', 1],
  B: ['z', -1],
};

function turn(face: Face, amount: number): FaceTurn {
  return { face, amount: mod4(amount) as 1 | 2 | 3 };
}

const TOKEN = /^(?:([URFDLB])|([urfdlb])|([URFDLB])w|([MES])|([xyz]))(2'|2|'|)$/;

/**
 * Read an algorithm held in `frame`. Returns the face turns of each token and the frame you
 * hold at the end. Throws an Error naming the first token it can't read.
 */
export function parseAlg(text: string, frame: Frame): { steps: AlgStep[]; endFrame: Frame } {
  const steps: AlgStep[] = [];
  let f = frame;
  for (const token of text.split(' ').filter(Boolean)) {
    const m = TOKEN.exec(token);
    if (!m) throw new Error(`Not a move: ${token}`);
    const a = m[6] === '' ? 1 : m[6] === "'" ? 3 : 2;
    const face = m[1] as Face | undefined;
    const wide = (m[2]?.toUpperCase() ?? m[3]) as Face | undefined;
    const slice = m[4] as 'M' | 'E' | 'S' | undefined;
    const rotation = m[5] as Axis | undefined;
    let turns: FaceTurn[] = [];
    if (face) {
      turns = [turn(f[face], a)];
    } else if (wide) {
      turns = [turn(f[OPPOSITE[wide]], a)];
      const [axis, sign] = FACE_AXIS[wide];
      f = rotateFrame(f, axis, sign * a);
    } else if (slice === 'M') {
      turns = [turn(f.R, a), turn(f.L, -a)];
      f = rotateFrame(f, 'x', -a);
    } else if (slice === 'E') {
      turns = [turn(f.U, a), turn(f.D, -a)];
      f = rotateFrame(f, 'y', -a);
    } else if (slice === 'S') {
      turns = [turn(f.F, -a), turn(f.B, a)];
      f = rotateFrame(f, 'z', a);
    } else if (rotation) {
      f = rotateFrame(f, rotation, a);
    }
    steps.push({ text: token, turns });
  }
  return { steps, endFrame: f };
}

/** `k` quarter turns of your U, clockwise, as written; nothing for 0. */
export const U_TEXT = ['', 'U', 'U2', "U'"] as const;

/** An algorithm's text with your `pre` quarter turns of U written first. */
export function withUFirst(pre: number, alg: string): string {
  return [U_TEXT[pre], alg].filter(Boolean).join(' ');
}

/** The cube after `k` quarter turns of your U, which is our D however you hold the cube. */
export function turnU(state: CubeState, k: number): CubeState {
  return k % 4 === 0 ? state : applyTurn(state, turn('D', k));
}

/** The turns that undo `turns`: reversed, each turned the other way. */
export function invertTurns(turns: FaceTurn[]): FaceTurn[] {
  return [...turns].reverse().map((t) => turn(t.face, 4 - t.amount));
}

/**
 * Merge turns of the same face that are next to each other, or separated only by turns of the
 * opposite face (those commute, so `L R L'` is just `R`), dropping any that add up to nothing.
 */
export function simplifyTurns(turns: FaceTurn[]): FaceTurn[] {
  const out: FaceTurn[] = [];
  for (const t of turns) {
    // Look back past turns of the opposite face for a turn of the same face.
    let j = out.length - 1;
    while (j >= 0 && out[j].face === OPPOSITE[t.face]) j--;
    if (j >= 0 && out[j].face === t.face) {
      const amount = mod4(out[j].amount + t.amount);
      if (amount === 0) out.splice(j, 1);
      else out[j] = turn(t.face, amount);
    } else {
      out.push(t);
    }
  }
  // Removing a turn can bring two turns of the same face together, so repeat until stable.
  return out.length < turns.length ? simplifyTurns(out) : out;
}

/** A reported turn written in your notation for the frame you hold, such as `R'`. */
export function userTurnText(t: FaceTurn, frame: Frame): string {
  const yours = FACES.find((face) => frame[face] === t.face);
  if (!yours) throw new Error(`Frame has no face for ${t.face}`);
  return yours + (t.amount === 1 ? '' : t.amount === 2 ? '2' : "'");
}
