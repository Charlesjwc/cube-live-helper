import type { Page } from '@playwright/test';

/** Sets values in one of the app's stores, for what is random or slow to reach with the cube. */
export const setStore = (page: Page, file: string, store: string, values: object) =>
  page.evaluate(
    async ([file, store, values]) => {
      // The address the app loaded it from: the dev server adds a number to it after an edit, and
      // the plain address would then be a second copy of the store.
      const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
      const module = await import(/* @vite-ignore */ loaded.find((url) => url.includes(file))!);
      module[store].setState(values);
    },
    [file, store, values] as const,
  );
