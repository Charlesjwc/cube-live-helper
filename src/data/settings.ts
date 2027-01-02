/**
 * The settings, kept in localStorage: a simple key-value store in the browser for small
 * things. A missing or unreadable value means the setting's default.
 */

import type { StartWay, StopWay } from '../core/timer';

/** A choice between named values. */
function choiceSetting<T extends string>(name: string, values: readonly T[], byDefault: T) {
  const key = `cube-live-helper.${name}`;
  return {
    load(): T {
      try {
        const saved = localStorage.getItem(key);
        return values.find((value) => value === saved) ?? byDefault;
      } catch {
        return byDefault;
      }
    },
    save(value: T): void {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Storage blocked (for example a private window with storage off): the setting just
        // won't be remembered.
      }
    },
  };
}

/** An on/off setting. */
function setting(name: string, byDefault: boolean) {
  const choice = choiceSetting(name, ['on', 'off'], byDefault ? 'on' : 'off');
  return {
    load: (): boolean => choice.load() === 'on',
    save: (on: boolean): void => choice.save(on ? 'on' : 'off'),
  };
}

/** The 15-second inspection before a solve. */
export const inspectionSetting = setting('inspection', false);

/** How the timer starts and what stops it. Without a cube it always works with space. */
export const startSetting = choiceSetting<StartWay>('start', ['hold', 'tap'], 'hold');
export const stopSetting = choiceSetting<StopWay>('stop', ['solved', 'space'], 'solved');

/** No times during a solve, only the stages. */
export const hideTimeSetting = setting('hideTime', false);

/** Beeps at 8 and 12 seconds of the inspection. */
export const beepsSetting = setting('beeps', false);

/** The Helper switch: show the steps during a solve. */
export const helperSetting = setting('helper', true);

/** The scramble's finished turns become green, on the timer page. */
export const colorScrambleSetting = setting('colorScramble', true);

/** The picture of the cube after the scramble, on the timer page. */
export const scramblePictureSetting = setting('scramblePicture', true);

export type Theme = 'dark' | 'light';

/** The app's colors. */
export const themeSetting = choiceSetting<Theme>('theme', ['dark', 'light'], 'dark');
