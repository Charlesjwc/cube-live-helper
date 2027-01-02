/** Small helpers for the texts on the screen. */

/** "Green" for "green". */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "wrong turn" for "Wrong turn", inside a sentence. */
export const uncapitalize = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** For "second time" and "first case". */
export const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];

/** "1 turn", "8 turns": counted in moves (docs/CUBE_LOGIC.md section 7), but the app calls them turns */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const turnsText = (n: number) => plural(n, 'turn');
