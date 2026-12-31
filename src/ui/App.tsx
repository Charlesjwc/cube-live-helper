import { useEffect, useSyncExternalStore } from 'react';
import { startHelperController } from '../app/helperController';
import { currentPage, onPageChange } from '../app/page';
import { session } from '../app/session';
import { startTimerController } from '../app/timerController';
import { DebugPage } from './DebugPage';
import { HistoryPage } from './solves/HistoryPage';
import { SettingsPage } from './SettingsPage';
import { SolvePage } from './solves/SolvePage';
import { TimerPage } from './timer/TimerPage';
import { TopBar } from './TopBar';

const PAGES = {
  timer: TimerPage,
  history: HistoryPage,
  solve: SolvePage,
  settings: SettingsPage,
  debug: DebugPage,
};

/**
 * The top bar and the page the address asks for. The controllers run here, so a solve, the saved
 * solves and the helper go on whichever page is shown.
 */
export function App() {
  useEffect(() => startTimerController(), []);
  useEffect(() => startHelperController(), []);
  const page = useSyncExternalStore(onPageChange, currentPage);
  const PageView = PAGES[page];
  return (
    <>
      <TopBar page={page} />
      <PageView />
    </>
  );
}

// With ?demo in the address, Connect cube uses the simulated cube.
if (new URLSearchParams(location.search).has('demo')) session.setLibrary('demo');
