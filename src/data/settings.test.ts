import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  loadHelper,
  loadInspection,
  loadSubSplits,
  saveHelper,
  saveInspection,
  saveSubSplits,
} from './settings';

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

describe('helper setting', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it('is on by default', () => {
    expect(loadHelper()).toBe(true);
  });

  it('loads off after saving off, and on after saving on', () => {
    saveHelper(false);
    expect(loadHelper()).toBe(false);
    expect(localStorage.getItem('cube-live-helper.helper')).toBe('off');
    saveHelper(true);
    expect(loadHelper()).toBe(true);
    expect(localStorage.getItem('cube-live-helper.helper')).toBe('on');
  });

  it('loads a junk value as on', () => {
    localStorage.setItem('cube-live-helper.helper', 'maybe');
    expect(loadHelper()).toBe(true);
  });

  it('does not touch the inspection setting', () => {
    saveHelper(false);
    expect(loadInspection()).toBe(false);
    saveInspection(true);
    expect(loadHelper()).toBe(false);
  });

  it('is on when storage cannot be read, and saving does not throw', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(loadHelper()).toBe(true);
    expect(() => saveHelper(false)).not.toThrow();
  });
});

describe('pairs and OLL steps setting', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it('is off by default, and for a junk value', () => {
    expect(loadSubSplits()).toBe(false);
    localStorage.setItem('cube-live-helper.subSplits', 'maybe');
    expect(loadSubSplits()).toBe(false);
  });

  it('loads on after saving on, and off after saving off', () => {
    saveSubSplits(true);
    expect(loadSubSplits()).toBe(true);
    saveSubSplits(false);
    expect(loadSubSplits()).toBe(false);
  });

  it('is off when storage cannot be read, and saving does not throw', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(loadSubSplits()).toBe(false);
    expect(() => saveSubSplits(true)).not.toThrow();
  });
});
