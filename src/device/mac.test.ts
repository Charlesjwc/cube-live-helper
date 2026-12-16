import { describe, expect, it } from 'vitest';
import { normalizeMac } from './mac';

describe('normalizeMac', () => {
  it('formats a MAC typed with separators', () => {
    expect(normalizeMac('ab:12:cd:34:ef:56')).toBe('AB:12:CD:34:EF:56');
    expect(normalizeMac('AB-12-CD-34-EF-56')).toBe('AB:12:CD:34:EF:56');
  });

  it('formats a MAC typed without separators', () => {
    expect(normalizeMac(' ab12cd34ef56 ')).toBe('AB:12:CD:34:EF:56');
  });

  it('rejects the wrong number of digits', () => {
    expect(normalizeMac('AB:12:CD:34:EF')).toBeNull();
    expect(normalizeMac('AB:12:CD:34:EF:56:78')).toBeNull();
    expect(normalizeMac('')).toBeNull();
  });
});
