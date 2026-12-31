/**
 * The cube state, stored as pieces ("cubies"), as described in docs/CUBE_LOGIC.md section 1.
 *
 * - 8 corner slots: which corner piece sits in each slot (cp) and its twist 0, 1 or 2 (co).
 * - 12 edge slots: which edge piece sits in each slot (ep) and whether it is flipped, 0 or 1 (eo).
 * - Centers never move relative to each other, so they are not stored.
 *
 * Slot and piece numbers follow the usual solver convention (Kociemba), which is also what the
 * Bluetooth library and csTimer use:
 *   corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
 *   edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR, 9 FL, 10 BL, 11 BR
 *
 * This file has no React and no Bluetooth in it, so it is tested on its own (cube.test.ts).
 */

export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export const FACES: readonly Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export interface CubeState {
  readonly cp: readonly number[];
  readonly co: readonly number[];
  readonly ep: readonly number[];
  readonly eo: readonly number[];
}

export const SOLVED: CubeState = {
  cp: [0, 1, 2, 3, 4, 5, 6, 7],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

/**
 * One clockwise quarter turn of each face, written as "the piece that ends up in slot i came
 * from slot cp[i], and its twist goes up by co[i]".
 */
const FACE_TURNS: Record<Face, CubeState> = {
  U: {
    cp: [3, 0, 1, 2, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  R: {
    cp: [4, 1, 2, 0, 7, 5, 6, 3],
    co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  F: {
    cp: [1, 5, 2, 3, 0, 4, 6, 7],
    co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
    eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  },
  D: {
    cp: [0, 1, 2, 3, 5, 6, 7, 4],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  L: {
    cp: [0, 2, 6, 3, 4, 1, 5, 7],
    co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  B: {
    cp: [0, 1, 3, 7, 4, 5, 2, 6],
    co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
    eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
};

/** Do `b` after `a`. This is how every move is applied. */
function multiply(a: CubeState, b: CubeState): CubeState {
  return {
    cp: b.cp.map((from) => a.cp[from]),
    co: b.cp.map((from, i) => (a.co[from] + b.co[i]) % 3),
    ep: b.ep.map((from) => a.ep[from]),
    eo: b.ep.map((from, i) => (a.eo[from] + b.eo[i]) % 2),
  };
}

/** What the turns between two states do, as a state: the same turns take SOLVED there. */
export function between(from: CubeState, to: CubeState): CubeState {
  const corner = to.cp.map((piece) => from.cp.indexOf(piece));
  const edge = to.ep.map((piece) => from.ep.indexOf(piece));
  return {
    cp: corner,
    co: corner.map((slot, i) => (to.co[i] - from.co[slot] + 3) % 3),
    ep: edge,
    eo: edge.map((slot, i) => (to.eo[i] + from.eo[slot]) % 2),
  };
}

/** A face turn: the face and how many clockwise quarter turns (1 = R, 2 = R2, 3 = R'). */
export interface FaceTurn {
  face: Face;
  amount: 1 | 2 | 3;
}

/** Read one turn in standard notation, such as "R", "U'" or "F2". Returns null if it isn't one. */
export function parseFaceTurn(text: string): FaceTurn | null {
  const m = /^([URFDLB])(2|'|2'|)$/.exec(text.trim());
  if (!m) return null;
  const amount = m[2] === '' ? 1 : m[2] === "'" ? 3 : 2;
  return { face: m[1] as Face, amount };
}

export function formatFaceTurn(turn: FaceTurn): string {
  return turn.face + (turn.amount === 1 ? '' : turn.amount === 2 ? '2' : "'");
}

export function applyTurn(state: CubeState, turn: FaceTurn): CubeState {
  let s = state;
  for (let i = 0; i < turn.amount; i++) s = multiply(s, FACE_TURNS[turn.face]);
  return s;
}

/** Apply a sequence such as "R U R' U'". Throws on anything that isn't a plain face turn. */
export function applyAlg(state: CubeState, alg: string): CubeState {
  return alg
    .split(/\s+/)
    .filter(Boolean)
    .reduce((s, text) => {
      const turn = parseFaceTurn(text);
      if (!turn) throw new Error(`Not a face turn: ${text}`);
      return applyTurn(s, turn);
    }, state);
}

/** The cube after a scramble, done from solved with white on top and green in front. */
export const scrambledState = (scramble: string): CubeState => applyAlg(SOLVED, scramble);

export function isSolved(state: CubeState): boolean {
  return sameState(state, SOLVED);
}

export function sameState(a: CubeState, b: CubeState): boolean {
  const eq = (x: readonly number[], y: readonly number[]) => x.every((v, i) => v === y[i]);
  return eq(a.cp, b.cp) && eq(a.co, b.co) && eq(a.ep, b.ep) && eq(a.eo, b.eo);
}

// ---------------------------------------------------------------------------------------------
// The 54-sticker form ("facelets"), as the cube reports it: 9 stickers per face in the order
// U R F D L B, each face read left to right, top to bottom. A solved cube is
// UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB (each letter names a center color).
// ---------------------------------------------------------------------------------------------

const U = 0, R = 9, F = 18, D = 27, L = 36, B = 45; // prettier-ignore

/** The sticker positions of each corner slot, starting with its U or D sticker. */
const CORNER_FACELETS = [
  [U + 8, R + 0, F + 2],
  [U + 6, F + 0, L + 2],
  [U + 0, L + 0, B + 2],
  [U + 2, B + 0, R + 2],
  [D + 2, F + 8, R + 6],
  [D + 0, L + 8, F + 6],
  [D + 6, B + 8, L + 6],
  [D + 8, R + 8, B + 6],
];

/** The sticker positions of each edge slot. */
const EDGE_FACELETS = [
  [U + 5, R + 1],
  [U + 7, F + 1],
  [U + 3, L + 1],
  [U + 1, B + 1],
  [D + 5, R + 7],
  [D + 1, F + 7],
  [D + 3, L + 7],
  [D + 7, B + 7],
  [F + 5, R + 3],
  [F + 3, L + 5],
  [B + 5, L + 3],
  [B + 3, R + 5],
];

const faceOf = (position: number): Face => FACES[Math.floor(position / 9)];
/** The faces each corner slot touches. They are also the colors of the piece that belongs there. */
export const CORNER_COLORS = CORNER_FACELETS.map((stickers) => stickers.map(faceOf));
/** The same for the edges. */
export const EDGE_COLORS = EDGE_FACELETS.map((stickers) => stickers.map(faceOf));

export function toFacelets(state: CubeState): string {
  const out: Face[] = FACES.flatMap((face) => Array<Face>(9).fill(face));
  for (let slot = 0; slot < 8; slot++) {
    const piece = state.cp[slot];
    for (let k = 0; k < 3; k++) {
      out[CORNER_FACELETS[slot][(k + state.co[slot]) % 3]] = CORNER_COLORS[piece][k];
    }
  }
  for (let slot = 0; slot < 12; slot++) {
    const piece = state.ep[slot];
    for (let k = 0; k < 2; k++) {
      out[EDGE_FACELETS[slot][(k + state.eo[slot]) % 2]] = EDGE_COLORS[piece][k];
    }
  }
  return out.join('');
}

/**
 * Read a 54-sticker string back into pieces. Returns null if the stickers don't describe real
 * pieces (for example a sticker read wrongly). It does not check that the position is solvable.
 */
export function fromFacelets(facelets: string): CubeState | null {
  if (facelets.length !== 54) return null;
  const centers = FACES.map((_, i) => facelets[i * 9 + 4]);
  if (centers.join('') !== FACES.join('')) return null;
  const cp: number[] = [], co: number[] = [], ep: number[] = [], eo: number[] = []; // prettier-ignore
  for (let slot = 0; slot < 8; slot++) {
    const colors = CORNER_FACELETS[slot].map((p) => facelets[p]);
    const twist = colors.findIndex((c) => c === 'U' || c === 'D');
    if (twist < 0) return null;
    const a = colors[(twist + 1) % 3], b = colors[(twist + 2) % 3]; // prettier-ignore
    const piece = CORNER_COLORS.findIndex((pc) => pc[1] === a && pc[2] === b);
    if (piece < 0) return null;
    cp.push(piece);
    co.push(twist);
  }
  for (let slot = 0; slot < 12; slot++) {
    const [a, b] = EDGE_FACELETS[slot].map((p) => facelets[p]);
    let piece = EDGE_COLORS.findIndex((pc) => pc[0] === a && pc[1] === b);
    let flip = 0;
    if (piece < 0) {
      piece = EDGE_COLORS.findIndex((pc) => pc[0] === b && pc[1] === a);
      flip = 1;
    }
    if (piece < 0) return null;
    ep.push(piece);
    eo.push(flip);
  }
  const unique = (xs: number[], n: number) => new Set(xs).size === n;
  if (!unique(cp, 8) || !unique(ep, 12)) return null;
  return { cp, co, ep, eo };
}
