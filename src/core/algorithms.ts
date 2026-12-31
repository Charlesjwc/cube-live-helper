/**
 * The default algorithm for each of the 31 last-layer cases: 3 OLL edge cases, 7 OLL corner
 * cases and 21 PLL cases. Each is written from your point of view, with yellow on top.
 */

import { SOLVED, applyTurn, type CubeState } from './cube';
import { LL_FRAMES, invertTurns, parseAlg, type Frame } from './moves';

export type Step = 'oll-edges' | 'oll-corners' | 'pll';

export interface Algorithm {
  step: Step;
  /** The short case name used in code and in saved solves. */
  name: string;
  /** What the screen shows. */
  label: string;
  alg: string;
}

const a = (step: Step, name: string, label: string, alg: string): Algorithm => ({
  step,
  name,
  label,
  alg,
});

export const ALGORITHMS: readonly Algorithm[] = [
  a('oll-edges', 'Line', 'Line', "F R U R' U' F'"),
  a('oll-edges', 'L', 'L', "f R U R' U' f'"),
  a('oll-edges', 'Dot', 'Dot', "F R U R' U' F' f R U R' U' f'"),
  a('oll-corners', 'Sune', 'Sune', "R U R' U R U2 R'"),
  a('oll-corners', 'Antisune', 'Antisune', "R U2 R' U' R U' R'"),
  a('oll-corners', 'H', 'H', "R U R' U R U' R' U R U2 R'"),
  a('oll-corners', 'Pi', 'Pi', "R U2 R2 U' R2 U' R2 U2 R"),
  a('oll-corners', 'U', 'U (headlights)', "R2 D R' U2 R D' R' U2 R'"),
  a('oll-corners', 'T', 'T', "r U R' U' r' F R F'"),
  a('oll-corners', 'L', 'L (bowtie)', "F' r U R' U' r' F R"),
  a('pll', 'Ua', 'Ua', "M2 U M U2 M' U M2"),
  a('pll', 'Ub', 'Ub', "M2 U' M U2 M' U' M2"),
  a('pll', 'H', 'H', 'M2 U M2 U2 M2 U M2'),
  a('pll', 'Z', 'Z', "M' U M2 U M2 U M' U2 M2"),
  a('pll', 'Aa', 'Aa', "x R' U R' D2 R U' R' D2 R2 x'"),
  a('pll', 'Ab', 'Ab', "x R2 D2 R U R' D2 R U' R x'"),
  a('pll', 'E', 'E', "x' R U' R' D R U R' D' R U R' D R U' R' D' x"),
  a('pll', 'T', 'T', "R U R' U' R' F R2 U' R' U' R U R' F'"),
  a('pll', 'F', 'F', "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"),
  a('pll', 'Ja', 'Ja', "R' U L' U2 R U' R' U2 R L"),
  a('pll', 'Jb', 'Jb', "R U R' F' R U R' U' R' F R2 U' R'"),
  a('pll', 'Ra', 'Ra', "R U' R' U' R U R D R' U' R D' R' U2 R'"),
  a('pll', 'Rb', 'Rb', "R2 F R U R U' R' F' R U2 R' U2 R"),
  a('pll', 'Ga', 'Ga', "R2 U R' U R' U' R U' R2 U' D R' U R D'"),
  a('pll', 'Gb', 'Gb', "R' U' R U D' R2 U R' U R U' R U' R2 D"),
  a('pll', 'Gc', 'Gc', "R2 U' R U' R U R' U R2 U D' R U' R' D"),
  a('pll', 'Gd', 'Gd', "R U R' U' D R2 U' R U' R' U R' U R2 D'"),
  a('pll', 'Na', 'Na', "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"),
  a('pll', 'Nb', 'Nb', "R' U R U' R' F' U' F R U R' F R' F' R U' R"),
  a('pll', 'V', 'V', "R' U R U' R' f' U' R U2 R' U' R U' R' f R"),
  a('pll', 'Y', 'Y', "F R U' R' U' R U R' F' R U R' U' R' F R F'"),
];

/** The algorithm for a case, if there is one. */
export const findAlgorithm = (step: Step, name: string): Algorithm | undefined =>
  ALGORITHMS.find((alg) => alg.step === step && alg.name === name);

/** The algorithm for a case. Throws if there is none. */
export function algorithmFor(step: Step, name: string): Algorithm {
  const found = findAlgorithm(step, name);
  if (!found) throw new Error(`No algorithm for ${step} ${name}`);
  return found;
}

/** The position this algorithm solves when held in `frame`: its inverse applied to SOLVED. */
export function caseState(algorithm: Algorithm, frame: Frame = LL_FRAMES[0]): CubeState {
  const turns = parseAlg(algorithm.alg, frame).steps.flatMap((step) => step.turns);
  return invertTurns(turns).reduce(applyTurn, SOLVED);
}

// ---------------------------------------------------------------------------------------------
// F2L: the 41 standard cases, numbered in solvethecube.com order. Each is written for the
// front-right slot, with yellow on top.
// ---------------------------------------------------------------------------------------------

export type F2lGroup =
  'basic' | 'both-top' | 'white-up' | 'edge-in-slot' | 'corner-in-slot' | 'both-in-slot';

export const F2L_GROUP_LABELS: Record<F2lGroup, string> = {
  basic: 'Basic insert',
  'both-top': 'Corner and edge on top',
  'white-up': 'Corner on top, white facing up',
  'edge-in-slot': 'Corner on top, edge in its slot',
  'corner-in-slot': 'Corner in its slot, edge on top',
  'both-in-slot': 'Both in the slot, turned wrong',
};

export interface F2lCase {
  number: number;
  group: F2lGroup;
  alg: string;
}

const F2L_ALGS: readonly string[] = [
  "R U R'",
  "F' U' F",
  "U R U' R'",
  "U' F' U F",
  "U' R U' R' U R U R'",
  "U F' U F U' F' U' F",
  "U' R U R' U R U R'",
  "U F' U' F U' F' U' F",
  "d R' U2 R d' R U R'",
  "U' R U2 R' d R' U' R",
  "R U' R' U d R' U' R",
  "F' U F U' d' F U F'",
  "U F' U2 F U F' U2 F",
  "U' R U2 R' U' R U2 R'",
  "U F' U' F U F' U2 F",
  "U' R U R' U' R U2 R'",
  "R U2 R' U' R U R'",
  "F' U2 F U F' U' F",
  "U R U2 R' U R U' R'",
  "U' F' U2 F U' F' U F",
  "U2 R U R' U R U' R'",
  "U2 F' U' F U' F' U F",
  "R U R' U2 R U R' U' R U R'",
  "y' R' U' R U2 R' U' R U R' U' R",
  "U F' U F U F' U2 F",
  "U' R U' R' U' R U2 R'",
  "U F' U' F d' F U F'",
  "U' R U R' d R' U' R",
  "R U' R' d R' U R",
  "R U R' U' R U R' U' R U R'",
  "U R U' R' U' F' U F",
  "U' F' U F U R U' R'",
  "F' U F U' F' U F",
  "R U' R' U R U' R'",
  "R U R' U' R U R'",
  "F' U' F U F' U' F",
  "R U' R' U R U2 R' U R U' R'",
  "R U' R' U' R U R' U' R U2 R'",
  "R U R' U' R U' R' U d R' U' R",
  "R U' R' d R' U' R U' R' U' R",
  "R U' R' d R' U2 R U R' U2 R",
];

/** The last case number of each group, in order. */
const F2L_GROUP_ENDS: readonly (readonly [F2lGroup, number])[] = [
  ['basic', 4],
  ['both-top', 16],
  ['white-up', 24],
  ['edge-in-slot', 30],
  ['corner-in-slot', 36],
  ['both-in-slot', 41],
];

export const F2L_CASES: readonly F2lCase[] = F2L_ALGS.map((alg, i) => {
  const number = i + 1;
  const group = F2L_GROUP_ENDS.find(([, end]) => number <= end)![0];
  return { number, group, alg };
});
