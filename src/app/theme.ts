import { create } from 'zustand';
import { themeSetting, type Theme } from '../data/settings';

/** The dark or light colors: a small store, and `data-theme` on <html>, which ui/styles/shared.css reads. */
export const useTheme = create<{ theme: Theme }>(() => ({ theme: themeSetting.load() }));

/** Put the theme on the page. Called once before React draws, so the page never flashes. */
export function applyTheme(): void {
  document.documentElement.dataset.theme = useTheme.getState().theme;
}

/** Switch the theme, and remember the choice. */
export function setTheme(theme: Theme): void {
  themeSetting.save(theme);
  useTheme.setState({ theme });
  applyTheme();
}
