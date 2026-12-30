import { useEffect, useRef } from 'react';
import { pageLink, type Page } from '../app/page';
import { session } from '../app/session';
import { useApp, type Status } from '../app/store';
import { setTheme, useTheme } from '../app/theme';
import { setCubeMenu } from '../app/timerController';
import { useTimer } from '../app/timerStore';

const LINKS: { page: 'timer' | 'history' | 'settings'; name: string }[] = [
  { page: 'timer', name: 'Timer' },
  { page: 'history', name: 'History' },
  { page: 'settings', name: 'Settings' },
];

const CUBE_TEXT: Record<Status, string> = {
  idle: 'Connect cube',
  disconnected: 'Connect cube',
  connecting: 'Connecting…',
  connected: 'Cube connected',
  reconnecting: 'Reconnecting…',
};

/** The bar at the top of every page: links, the theme button and the cube button. */
export function TopBar({ page }: { page: Page }) {
  // During a solve the links and the theme button are off, so nothing pulls you away from the timer.
  const idle = useTimer((s) => s.timer.type === 'idle');
  // But the browser's Back button can still leave the timer page: then its link leads back.
  const linkOn = (to: Page) => idle || (to === 'timer' && page !== 'timer');
  // The debug page is opened from the settings, and a solve's page from the history.
  const current = page === 'debug' ? 'settings' : page === 'solve' ? 'history' : page;
  const theme = useTheme((s) => s.theme);
  const other = theme === 'dark' ? 'light' : 'dark';
  const connectFailed = useApp((s) => s.connectFailed);
  const statusText = useApp((s) => s.statusText);
  return (
    <>
      <header className="top-bar">
        <h1>Cube Live Helper</h1>
        <nav aria-label="Pages">
          {LINKS.map((link) => (
            // A link without an address can't be followed.
            <a
              key={link.page}
              role="link"
              href={linkOn(link.page) ? pageLink(link.page) : undefined}
              aria-disabled={!linkOn(link.page)}
              aria-current={link.page === current ? 'page' : undefined}
            >
              {link.name}
            </a>
          ))}
        </nav>
        <div className="top-buttons">
          <button className="theme-button" disabled={!idle} onClick={() => setTheme(other)}>
            {other === 'light' ? 'Light' : 'Dark'}
          </button>
          <CubeButton />
        </div>
      </header>
      {connectFailed && (
        <p className="connect-error error-line" role="alert">
          {statusText}
        </p>
      )}
    </>
  );
}

/** Connects the cube; once there is one, opens a small menu instead. */
function CubeButton() {
  const status = useApp((s) => s.status);
  const open = useTimer((s) => s.cubeMenu);
  const live = status === 'connected' || status === 'reconnecting';
  const box = useRef<HTMLDivElement>(null);

  // A click outside closes the menu; Esc does too, in the timer controller.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setCubeMenu(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // The cube is gone (you disconnected, or reconnecting was given up): so is its menu.
  useEffect(() => {
    if (!live) setCubeMenu(false);
  }, [live]);

  return (
    <div className="cube-box" ref={box}>
      <button
        className="cube-button"
        disabled={status === 'connecting'}
        aria-expanded={live ? open : undefined}
        onClick={() => (live ? setCubeMenu(!open) : void session.connect())}
      >
        <span className={`dot dot-${status}`} />
        {CUBE_TEXT[status]}
      </button>
      {live && open && <CubeMenu />}
    </div>
  );
}

function CubeMenu() {
  const { status, deviceName, battery } = useApp();
  return (
    <div className="cube-menu">
      <div>
        <strong>{deviceName}</strong>
        {battery !== null && <div className="small">Battery {battery}%</div>}
      </div>
      <button
        disabled={status !== 'connected'}
        onClick={() => {
          setCubeMenu(false);
          void session.markSolved();
        }}
      >
        My cube is solved
      </button>
      <p className="small">
        Press this when the cube on screen doesn't match the one in your hands. Solve yours first.
      </p>
      <button onClick={() => void session.disconnect()}>Disconnect</button>
    </div>
  );
}
