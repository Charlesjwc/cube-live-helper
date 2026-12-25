import { useEffect, useState } from 'react';
import { DebugPage } from './DebugPage';
import { session } from '../app/session';
import { TimerPage } from './TimerPage';

/**
 * Picks the page from the part of the address after '#': '#debug' is the connection test page,
 * anything else the timer. Changing the '#' part doesn't reload the page, so the Bluetooth
 * connection stays up when switching.
 */
export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash === '#debug' ? <DebugPage /> : <TimerPage />;
}

// With ?demo in the address, Connect uses the simulated cube.
if (new URLSearchParams(location.search).has('demo')) session.setLibrary('demo');
