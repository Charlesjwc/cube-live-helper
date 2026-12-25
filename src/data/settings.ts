/**
 * The on/off settings, kept in localStorage: a simple key-value store in the browser for small
 * things. A missing or unreadable value means the setting's default.
 */

function setting(name: string, byDefault: boolean) {
  const key = `cube-live-helper.${name}`;
  return {
    load(): boolean {
      try {
        const value = localStorage.getItem(key);
        return value === 'on' || value === 'off' ? value === 'on' : byDefault;
      } catch {
        return byDefault;
      }
    },
    save(on: boolean): void {
      try {
        localStorage.setItem(key, on ? 'on' : 'off');
      } catch {
        // Storage blocked (for example a private window with storage off): the setting just
        // won't be remembered.
      }
    },
  };
}

/** The 15-second inspection before a solve. */
export const inspectionSetting = setting('inspection', false);

/** The Helper switch: show the Helper panel. */
export const helperSetting = setting('helper', true);

/** The "Show pairs and OLL steps" tick box of the expanded history table. */
export const subSplitsSetting = setting('subSplits', false);
