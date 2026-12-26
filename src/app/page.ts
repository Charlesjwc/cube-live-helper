/**
 * The pages, picked by the part of the address after '#': nothing is the timer. Changing that part
 * doesn't reload the app, so the Bluetooth connection and a running solve go on.
 */
export type Page = 'timer' | 'history' | 'settings' | 'debug';

const HASHES: Record<Page, string> = {
  timer: '#',
  history: '#history',
  settings: '#settings',
  debug: '#debug',
};

/** The link to a page. */
export const pageLink = (page: Page): string => HASHES[page];

/** The page of the current address; an unknown one is the timer. */
export function currentPage(): Page {
  const pages = Object.keys(HASHES) as Page[];
  return pages.find((page) => HASHES[page] === location.hash) ?? 'timer';
}

export function goToPage(page: Page): void {
  location.hash = HASHES[page];
}
