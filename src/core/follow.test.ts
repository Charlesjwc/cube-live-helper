import { describe, expect, it } from 'vitest';
import { SOLVED, applyTurn } from './cube';
import { locate, partwayStates, partwayStep, pathOf, skipRotations } from './follow';
import { LL_FRAMES, parseAlg } from './moves';

const frame = LL_FRAMES[0];

describe('the shared path code', () => {
  it('pathOf gives the state after each written step', () => {
    const { steps, path } = pathOf("R U R'", frame, SOLVED);
    expect(steps.map((s) => s.text)).toEqual(['R', 'U', "R'"]);
    expect(path).toHaveLength(4);
    expect(path[0]).toBe(SOLVED);
    expect(path[1]).toEqual(applyTurn(SOLVED, steps[0].turns[0]));
  });

  it('locate finds a state on the path, partway through a step, or nowhere', () => {
    const { steps, path } = pathOf("R U2 R'", frame, SOLVED);
    expect(locate("R U2 R'", frame, SOLVED, 0, path[2])).toEqual({ done: 2, partway: false });
    const half = applyTurn(path[1], { face: steps[1].turns[0].face, amount: 1 });
    expect(locate("R U2 R'", frame, SOLVED, 1, half)).toEqual({ done: 1, partway: true });
    const wrong = applyTurn(path[1], { face: 'F', amount: 1 });
    expect(locate("R U2 R'", frame, SOLVED, 1, wrong)).toBeNull();
  });

  it('skipRotations steps past rotations only', () => {
    const { steps } = parseAlg("y R x' U", frame);
    expect(skipRotations(steps, 0)).toBe(1);
    expect(skipRotations(steps, 2)).toBe(3);
    expect(skipRotations(steps, 1)).toBe(1);
  });

  it('partwayStates and partwayStep treat opposite faces as one step', () => {
    const { steps } = parseAlg("U' D R", frame);
    const merged = partwayStep(steps, 0);
    expect(merged.turns).toHaveLength(2);
    // Either turn alone is partway; none and both are not.
    expect(partwayStates(SOLVED, merged)).toHaveLength(2);
    expect(partwayStep(steps, 1)).toBe(steps[1]);
  });
});
