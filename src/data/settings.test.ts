import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadInspection, saveInspection } from './settings';

describe('inspection setting', () => {
  beforeEach(() => {
    // A stand-in for the browser's localStorage (the tests run outside a browser).
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it('is off by default', () => {
    expect(loadInspection()).toBe(false);
  });

  it('loads on after saving on, and off after saving off', () => {
    saveInspection(true);
    expect(loadInspection()).toBe(true);
    expect(localStorage.getItem('cube-live-helper.inspection')).toBe('on');
    saveInspection(false);
    expect(loadInspection()).toBe(false);
  });

  it('loads a junk value as off', () => {
    localStorage.setItem('cube-live-helper.inspection', 'yes please');
    expect(loadInspection()).toBe(false);
  });

  it('is off when storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(loadInspection()).toBe(false);
  });
});
