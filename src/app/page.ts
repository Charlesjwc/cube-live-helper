/**
 * The pages, picked by the part of the address after '#': nothing is the timer. Changing that part
 * doesn't reload the app, so the Bluetooth connection and a running solve go on.
 */
export type Page = 'timer' | 'history' | 'debug';

const HASHES: Record<Page, string> = { timer: '#', history: '#history', debug: '#debug' };

/** The link to a page. */
export const pageLink = (page: Page): string => HASHES[page];

/** The page of the current address; an unknown one is the timer. */
export function currentPage(): Page {
  if (location.hash === HASHES.history) return 'history';
  if (location.hash === HASHES.debug) return 'debug';
  return 'timer';
}

export function goToPage(page: Page): void {
  location.hash = HASHES[page];
}
