import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detailedSetting,
  helperSetting,
  inspectionSetting,
  scramblePictureSetting,
  subSplitsSetting,
  themeSetting,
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
    expect(inspectionSetting.load()).toBe(false);
  });

  it('loads on after saving on, and off after saving off', () => {
    inspectionSetting.save(true);
    expect(inspectionSetting.load()).toBe(true);
    expect(localStorage.getItem('cube-live-helper.inspection')).toBe('on');
    inspectionSetting.save(false);
    expect(inspectionSetting.load()).toBe(false);
  });

  it('loads a junk value as off', () => {
    localStorage.setItem('cube-live-helper.inspection', 'yes please');
    expect(inspectionSetting.load()).toBe(false);
  });

  it('is off when storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(inspectionSetting.load()).toBe(false);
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
    expect(helperSetting.load()).toBe(true);
  });

  it('loads off after saving off, and on after saving on', () => {
    helperSetting.save(false);
    expect(helperSetting.load()).toBe(false);
    expect(localStorage.getItem('cube-live-helper.helper')).toBe('off');
    helperSetting.save(true);
    expect(helperSetting.load()).toBe(true);
    expect(localStorage.getItem('cube-live-helper.helper')).toBe('on');
  });

  it('loads a junk value as on', () => {
    localStorage.setItem('cube-live-helper.helper', 'maybe');
    expect(helperSetting.load()).toBe(true);
  });

  it('does not touch the inspection setting', () => {
    helperSetting.save(false);
    expect(inspectionSetting.load()).toBe(false);
    inspectionSetting.save(true);
    expect(helperSetting.load()).toBe(false);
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
    expect(helperSetting.load()).toBe(true);
    expect(() => helperSetting.save(false)).not.toThrow();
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
    expect(subSplitsSetting.load()).toBe(false);
    localStorage.setItem('cube-live-helper.subSplits', 'maybe');
    expect(subSplitsSetting.load()).toBe(false);
  });

  it('loads on after saving on, and off after saving off', () => {
    subSplitsSetting.save(true);
    expect(subSplitsSetting.load()).toBe(true);
    subSplitsSetting.save(false);
    expect(subSplitsSetting.load()).toBe(false);
  });

  it('is off when storage cannot be read, and saving does not throw', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(subSplitsSetting.load()).toBe(false);
    expect(() => subSplitsSetting.save(true)).not.toThrow();
  });
});

describe('theme setting', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it('is dark by default, and for a junk value', () => {
    expect(themeSetting.load()).toBe('dark');
    localStorage.setItem('cube-live-helper.theme', 'purple');
    expect(themeSetting.load()).toBe('dark');
  });

  it('loads the saved theme', () => {
    themeSetting.save('light');
    expect(themeSetting.load()).toBe('light');
    themeSetting.save('dark');
    expect(themeSetting.load()).toBe('dark');
  });

  it('is dark when storage cannot be read, and saving does not throw', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(themeSetting.load()).toBe('dark');
    expect(() => themeSetting.save('light')).not.toThrow();
  });
});

describe('scramble picture setting', () => {
  it('is on by default and for a junk value, and remembers off', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    expect(scramblePictureSetting.load()).toBe(true);
    scramblePictureSetting.save(false);
    expect(scramblePictureSetting.load()).toBe(false);
    localStorage.setItem('cube-live-helper.scramblePicture', 'maybe');
    expect(scramblePictureSetting.load()).toBe(true);
  });
});

describe('detailed mode setting', () => {
  it('is off by default, and remembers on', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    expect(detailedSetting.load()).toBe(false);
    detailedSetting.save(true);
    expect(detailedSetting.load()).toBe(true);
    expect(localStorage.getItem('cube-live-helper.detailed')).toBe('on');
  });
});
