import { describe, expect, it } from 'vitest';
import { averageOf, best, effectiveMs } from './stats';
import { NO_PENALTY } from './timer';

const ok = (s: number) => ({ timeMs: s * 1000, penalty: NO_PENALTY });
const dnf = (s: number) => ({ timeMs: s * 1000, penalty: { plus2s: 0, dnf: true } });
const plus2 = (s: number) => ({ timeMs: s * 1000, penalty: { plus2s: 1, dnf: false } });

describe('stats', () => {
  it('applies penalties', () => {
    expect(effectiveMs(10000, NO_PENALTY)).toBe(10000);
    expect(effectiveMs(10000, { plus2s: 2, dnf: false })).toBe(14000);
    expect(effectiveMs(10000, { plus2s: 1, dnf: true })).toBe(Infinity);
  });

  it('finds the best non-DNF time', () => {
    expect(best([ok(12), dnf(5), plus2(9)])).toBe(11000);
    expect(best([dnf(5)])).toBeNull();
    expect(best([])).toBeNull();
  });

  it('averages 5 without the best and worst', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8), ok(20)], 5)).toBe(12000);
  });

  it('counts one DNF as the worst', () => {
    expect(averageOf([ok(10), ok(12), dnf(1), ok(8), ok(14)], 5)).toBe(12000);
  });

  it('makes the average a DNF with two DNFs', () => {
    expect(averageOf([ok(10), dnf(12), dnf(1), ok(8), ok(14)], 5)).toBe(Infinity);
  });

  it('gives null with fewer solves than needed', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8)], 5)).toBeNull();
  });

  it('uses only the newest n solves', () => {
    expect(averageOf([ok(10), ok(12), ok(14), ok(8), ok(20), dnf(1), dnf(1)], 5)).toBe(12000);
  });

  it('averages 12', () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((s) => ok(s + 10));
    // Drop 11 and 22; the rest (12..21) average 16.5.
    expect(averageOf(list, 12)).toBe(16500);
  });
});
