/**
 * The pages, picked by the part of the address after '#': nothing is the timer. Changing that part
 * doesn't reload the app, so the Bluetooth connection and a running solve go on.
 */
/** The pages with a fixed address. */
type MainPage = 'timer' | 'history' | 'settings' | 'debug';
export type Page = MainPage | 'solve';

const HASHES: Record<MainPage, string> = {
  timer: '#',
  history: '#history',
  settings: '#settings',
  debug: '#debug',
};

/** The link to a page. */
export const pageLink = (page: MainPage): string => HASHES[page];

/** The page of the current address; an unknown one is the timer. */
export function currentPage(): Page {
  if (currentSolve() !== null) return 'solve';
  const pages = Object.keys(HASHES) as MainPage[];
  return pages.find((page) => HASHES[page] === location.hash) ?? 'timer';
}

export function goToPage(page: MainPage): void {
  location.hash = HASHES[page];
}

/** The id of the solve whose page the address asks for (#solve-12), or null. */
export function currentSolve(): number | null {
  const id = /^#solve-(\d+)$/.exec(location.hash)?.[1];
  return id === undefined ? null : Number(id);
}

/** The link to a solve's page. */
export const solveLink = (id: number): string => `#solve-${id}`;

export function goToSolve(id: number): void {
  location.hash = solveLink(id);
}

/** To History, in place of an address whose solve isn't there: Back then skips it. */
export function replaceWithHistory(): void {
  location.replace(HASHES.history);
}

/** Calls `listener` when the address asks for another page. Returns a function that stops it. */
export function onPageChange(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}
