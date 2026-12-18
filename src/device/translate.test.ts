import { describe, expect, it } from 'vitest';
import type { SmartCubeEvent } from 'smartcube-web-bluetooth';
import { translate as fromSmartcube } from './smartcube';

const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
const SOLVED_2X2 = 'UUUURRRRFFFFDDDDLLLLBBBB';

// The events are built by hand, so they are cast to the library's type.
const translate = (e: object) => fromSmartcube(e as SmartCubeEvent);

describe('smartcube event translation', () => {
  it('turns a MOVE into a turn', () => {
    const e = translate({
      type: 'MOVE',
      timestamp: 1,
      serial: 7,
      face: 1,
      direction: 1,
      move: "R'",
      localTimestamp: 1234,
      cubeTimestamp: 5678,
    });
    expect(e).toEqual({
      type: 'move',
      turn: { face: 'R', amount: 3 },
      serial: 7,
      hostTime: 1234,
      cubeTime: 5678,
    });
  });

  it('keeps a recovered MOVE with no computer time', () => {
    const e = translate({
      type: 'MOVE',
      timestamp: 1,
      serial: 8,
      face: 0,
      direction: 0,
      move: 'U',
      localTimestamp: null,
      cubeTimestamp: null,
    });
    expect(e).toMatchObject({ type: 'move', hostTime: null, cubeTime: null });
  });

  it('passes on 54-sticker FACELETS', () => {
    expect(translate({ type: 'FACELETS', timestamp: 1, serial: 0, facelets: SOLVED })).toEqual({
      type: 'facelets',
      facelets: SOLVED,
    });
  });

  it('drops FACELETS that are not 54 stickers', () => {
    expect(translate({ type: 'FACELETS', timestamp: 1, serial: 0, facelets: SOLVED_2X2 })).toBe(
      null,
    );
  });

  it('turns BATTERY into a battery level', () => {
    expect(translate({ type: 'BATTERY', timestamp: 1, batteryLevel: 80 })).toEqual({
      type: 'battery',
      level: 80,
    });
  });

  it('passes on DISCONNECT', () => {
    expect(translate({ type: 'DISCONNECT', timestamp: 1 })).toEqual({ type: 'disconnect' });
  });

  it('drops events we do not use', () => {
    expect(translate({ type: 'HARDWARE', timestamp: 1, hardwareName: 'x' })).toBeNull();
  });
});
