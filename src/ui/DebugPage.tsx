import { useState } from 'react';
import { isSolved } from '../core/cube';
import { webBluetoothAvailable } from '../device/connect';
import { loadMac, normalizeMac, saveMac } from '../device/mac';
import { LIBRARY_NAMES, type LibraryId } from '../device/types';
import { CubeView } from './CubeView';
import { goToPage } from '../app/page';
import { session } from '../app/session';
import { useApp, type AppState } from '../app/store';

const DEMO = new URLSearchParams(location.search).has('demo');

/** The connection test page, a debug tool (opened from the settings, or with #debug). */
export function DebugPage() {
  return (
    <main>
      <div className="page-head">
        <button onClick={() => goToPage('settings')}>Back to settings</button>
        <h2 className="page-title">Debug page</h2>
      </div>
      {!webBluetoothAvailable() && !DEMO && (
        <p className="warning">
          This browser has no Web Bluetooth. Open this page in Chrome or Edge on a computer.
        </p>
      )}
      <div className="layout">
        <section className="panel">
          <ConnectPanel />
          <StatsPanel />
        </section>
        <section className="panel cube-panel">
          <CubeView />
          <CubeStatus />
        </section>
        <section className="panel">
          <MoveList />
        </section>
      </div>
      <LogPanel />
    </main>
  );
}

function ConnectPanel() {
  const { library, status, statusText, deviceName, mac, battery } = useApp();
  const [macText, setMacText] = useState(loadMac());
  const busy = status === 'connecting';
  const live = status === 'connected' || status === 'reconnecting';
  const libraries: LibraryId[] = DEMO ? ['smartcube', 'demo'] : ['smartcube'];

  return (
    <div>
      <h2>Connection</h2>
      <label>
        Bluetooth library
        <select
          value={library}
          disabled={busy || live}
          onChange={(e) => session.setLibrary(e.target.value as LibraryId)}
        >
          {libraries.map((id) => (
            <option key={id} value={id}>
              {LIBRARY_NAMES[id]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Cube MAC address (only if asked)
        <input
          value={macText}
          placeholder="AB:12:CD:34:EF:56"
          onChange={(e) => setMacText(e.target.value)}
          onBlur={() => {
            const m = normalizeMac(macText);
            if (m) {
              saveMac(m);
              setMacText(m);
            } else if (macText.trim() === '') {
              saveMac('');
            }
          }}
        />
      </label>
      <div className="buttons">
        {!live ? (
          <button disabled={busy} onClick={() => void session.connect()}>
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        ) : (
          <button onClick={() => void session.disconnect()}>Disconnect</button>
        )}
      </div>
      <p className={`status status-${status}`}>{statusText}</p>
      {deviceName && (
        <p className="small">
          {deviceName}
          {mac && ` · ${mac}`}
          {battery !== null && ` · battery ${battery}%`}
        </p>
      )}
    </div>
  );
}

function CubeStatus() {
  const { cube, lastCheck, status } = useApp();
  const connected = status === 'connected';
  return (
    <div className="cube-status">
      <p>
        {cube === null ? 'Waiting for the cube…' : isSolved(cube) ? 'Solved' : 'Scrambled'}
        {lastCheck && (
          <span className={lastCheck.ok ? 'ok' : 'bad'}>
            {lastCheck.ok ? ' · matches the cube' : ' · did NOT match the cube (resynced)'}
          </span>
        )}
      </p>
      <div className="buttons">
        <button disabled={!connected} onClick={() => session.checkNow()}>
          Check against cube
        </button>
        <button disabled={!connected} onClick={() => void session.markSolved()}>
          My cube is solved
        </button>
      </div>
    </div>
  );
}

function MoveList() {
  const moves = useApp((s) => s.moves);
  return (
    <div>
      <h2>Turns</h2>
      <p className="small">Newest first. ⚠ marks a turn that needed recovering.</p>
      <ol className="moves" reversed>
        {moves.map((m) => (
          <li key={m.n} className={m.recovered || m.gapBefore ? 'flag' : ''}>
            <span className="n">{m.n}</span>
            <span className="turn">{m.text}</span>
            <span className="small">
              {m.sincePrev !== null ? `+${m.sincePrev} ms` : ''}
              {m.recovered && ' ⚠ recovered'}
              {m.gapBefore > 0 && ` ⚠ ${m.gapBefore} skipped before`}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StatsPanel() {
  const state = useApp();
  const { stats } = state;
  const [copied, setCopied] = useState(false);
  const rows: [string, string | number][] = [
    ['Turns', stats.moves],
    ['Recovered turns', stats.recoveredMoves],
    ['Move counter gaps', stats.counterGaps],
    ['Checks passed', stats.checksPassed],
    ['Checks failed', stats.checksFailed],
    ['Disconnects', stats.disconnects],
    ['Auto reconnects', stats.autoReconnects],
    [
      'After reconnect: matched / differed',
      `${stats.reconnectMatched} / ${stats.reconnectDiffered}`,
    ],
    ['Connect time', stats.lastConnectMs === null ? '–' : `${stats.lastConnectMs} ms`],
    [
      'Last reconnect time',
      stats.lastReconnectMs === null ? '–' : `${(stats.lastReconnectMs / 1000).toFixed(1)} s`,
    ],
  ];
  return (
    <div>
      <h2>Reliability</h2>
      <table className="stats">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="buttons">
        <button
          onClick={() => {
            void navigator.clipboard.writeText(report(state)).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy report'}
        </button>
        <button onClick={() => session.resetStats()}>Start a new count</button>
      </div>
    </div>
  );
}

function LogPanel() {
  const log = useApp((s) => s.log);
  return (
    <details className="panel log">
      <summary>Event log ({log.length})</summary>
      <ul>
        {log.map((l, i) => (
          <li key={i}>
            <span className="small">{new Date(l.at).toLocaleTimeString()}</span> {l.text}
          </li>
        ))}
      </ul>
    </details>
  );
}

function report(s: AppState): string {
  const st = s.stats;
  return [
    `Cube Live Helper connection report (${new Date().toLocaleString()})`,
    `Library: ${LIBRARY_NAMES[s.library]}`,
    `Cube: ${s.deviceName || 'unknown'}`,
    `Turns: ${st.moves}`,
    `Recovered turns: ${st.recoveredMoves}`,
    `Move counter gaps: ${st.counterGaps}`,
    `Checks passed / failed: ${st.checksPassed} / ${st.checksFailed}`,
    `Disconnects: ${st.disconnects}, auto reconnects: ${st.autoReconnects}`,
    `After reconnect, matched / differed: ${st.reconnectMatched} / ${st.reconnectDiffered}`,
    `Connect time: ${st.lastConnectMs ?? '-'} ms, last reconnect: ${st.lastReconnectMs ?? '-'} ms`,
    `Browser: ${navigator.userAgent}`,
    '',
    'Log (newest first):',
    ...s.log.slice(0, 50).map((l) => `${new Date(l.at).toLocaleTimeString()} ${l.text}`),
  ].join('\n');
}
