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
