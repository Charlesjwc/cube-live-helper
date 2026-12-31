import { session } from '../../app/session';
import { useApp } from '../../app/store';
import { webBluetoothAvailable } from '../../device/connect';
import { ScramblePicture } from './ScramblePicture';

/** In the middle of the timer page before there is a cube: how to connect it. */
export function ConnectCard() {
  const connecting = useApp((s) => s.status === 'connecting');
  const demo = useApp((s) => s.library === 'demo');
  return (
    <section className="card connect-card">
      <div className="connect-text">
        <h2>Connect your cube</h2>
        {demo || webBluetoothAvailable() ? (
          <>
            <ol>
              <li>Turn any side once to wake it up.</li>
              <li>Press Connect and pick your cube in the list.</li>
              <li>Press Pair. The cube on screen then moves with yours.</li>
            </ol>
            <button
              className="selected"
              disabled={connecting}
              onClick={() => void session.connect()}
            >
              {connecting ? 'Connecting…' : 'Connect'}
            </button>
          </>
        ) : (
          <p>
            This browser can't connect to a cube. Open this page in Chrome or Edge on a computer.
          </p>
        )}
        <p className="connect-without">
          No cube nearby? You can still time solves with the space bar. Splits and the helper need
          the cube.
        </p>
      </div>
      <ScramblePicture />
    </section>
  );
}
