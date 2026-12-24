/**
 * The inspection setting, kept in localStorage: a simple key-value store in the browser for
 * small things such as one setting. A missing or unreadable value means off.
 */

const KEY = 'cube-live-helper.inspection';

export function loadInspection(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveInspection(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked (for example a private window with storage off): the setting just won't
    // be remembered.
  }
}

/**
 * The Helper switch (show the last-layer panel), kept the same way. A missing or unreadable
 * value means on.
 */
const HELPER_KEY = 'cube-live-helper.helper';

export function loadHelper(): boolean {
  try {
    return localStorage.getItem(HELPER_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveHelper(on: boolean): void {
  try {
    localStorage.setItem(HELPER_KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked: the setting just won't be remembered.
  }
}

/**
 * The "Show pairs and OLL steps" tick box of the expanded history table, kept the same way. A
 * missing or unreadable value means off.
 */
const SUB_SPLITS_KEY = 'cube-live-helper.subSplits';

export function loadSubSplits(): boolean {
  try {
    return localStorage.getItem(SUB_SPLITS_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveSubSplits(on: boolean): void {
  try {
    localStorage.setItem(SUB_SPLITS_KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked: the setting just won't be remembered.
  }
}
