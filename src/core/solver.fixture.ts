import { findAlgorithm } from './algorithms';
import { finalAuf, holdAdvice, recognize } from './cases';
import { bestCross } from './cross';
import { FACES, SOLVED, applyTurn, type CubeState, type FaceTurn } from './cube';
import { recognizePairs, suggestPair, takeOut } from './f2l';
import { D, applyTurns, turnsOf } from './f2l.fixture';
import { f2lDone, stagesDone } from './stages';

/** Someone who solves the way the app shows, with room for mistakes. */
export class Solver {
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

export function randomTurns(random: () => number, count: number): FaceTurn[] {
  const out: FaceTurn[] = [];
  while (out.length < count) {
    const face = FACES[Math.floor(random() * 6)];
    if (out.at(-1)?.face === face) continue;
    out.push({ face, amount: (1 + Math.floor(random() * 3)) as 1 | 2 | 3 });
  }
  return out;
}

/** At a scrambled cube. */
export const newSolver = (random: () => number) =>
  new Solver(applyTurns(SOLVED, randomTurns(random, 25)));
