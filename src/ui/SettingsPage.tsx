import type { ReactNode } from 'react';
import { setHelper } from '../app/helperController';
import { useHelper } from '../app/helperStore';
import { goToPage } from '../app/page';
import { session } from '../app/session';
import { useApp } from '../app/store';
import { setTheme, useTheme } from '../app/theme';
import {
  setBeeps,
  setColorScramble,
  setHideTime,
  setInspection,
  setScramblePicture,
  setStartWay,
  setStopWay,
} from '../app/savedSolves';
import { useTimer } from '../app/timerStore';
import { ExportButton, ImportButton, ImportMessage } from './shared/SolveFiles';

interface Row {
  name: string;
  about: string;
  /** The buttons on the right. */
  buttons: () => ReactNode;
  /** Shown under the row. */
  below?: () => ReactNode;
}

/** Every setting, by card. A new setting is one more row here. */
const CARDS: { name: string; rows: Row[] }[] = [
  {
    name: 'Timer',
    rows: [
      { name: 'Inspection', about: '15 seconds before each solve', buttons: InspectionChoice },
      {
        name: 'Start',
        about: 'With tap, your next turn starts the timer (needs the cube)',
        buttons: StartChoice,
      },
      {
        name: 'Stop',
        about: 'Press space also counts the time until you press',
        buttons: StopChoice,
      },
      {
        name: 'Hide the running time',
        about: 'No times until you finish, only the stages',
        buttons: HideTimeChoice,
      },
      {
        name: 'Beep at 8 s and 12 s',
        about: 'One beep, then two, during inspection',
        buttons: BeepsChoice,
      },
    ],
  },
  {
    name: 'Helper',
    rows: [
      {
        name: 'Help during a solve',
        about: 'Shows the next step and its algorithm',
        buttons: HelperChoice,
      },
    ],
  },
  {
    name: 'Screen',
    rows: [
      {
        name: 'Color the scramble as you go',
        about: 'Finished turns become green',
        buttons: ColorScrambleChoice,
      },
      {
        name: 'Scramble picture',
        about: 'All six sides after the scramble, to check yours',
        buttons: ScramblePictureChoice,
      },
      { name: 'Colors', about: 'Also in the top bar', buttons: ThemeChoice },
    ],
  },
  {
    name: 'Cube and solves',
    rows: [
      {
        name: 'My cube is solved',
        about: 'Solve your cube first. Fixes the cube on screen when it is out of step',
        buttons: MarkSolvedButton,
      },
      {
        name: 'Saved solves',
        about: 'Kept in this browser on this computer',
        buttons: () => (
          <>
            <ExportButton name="Export" />
            <ImportButton name="Import" />
          </>
        ),
        below: ImportMessage,
      },
      {
        name: 'Debug page',
        about: 'Connection checks and the turn log',
        buttons: () => <button onClick={() => goToPage('debug')}>Open</button>,
      },
    ],
  },
];

/** The Settings page: cards of settings, each with its buttons on the right. */
export function SettingsPage() {
  return (
    <main className="settings">
      <h2 className="page-title">Settings</h2>
      <div className="settings-cards">
        {CARDS.map((card) => (
          <section key={card.name} className="panel" aria-label={card.name}>
            <h3>{card.name}</h3>
            {card.rows.map((row) => (
              <SettingRow key={row.name} row={row} />
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}

function SettingRow({ row }: { row: Row }) {
  const { buttons: Buttons, below: Below } = row;
  return (
    <div className="setting" role="group" aria-label={row.name}>
      <div className="setting-text">
        <strong>{row.name}</strong>
        <div className="small">{row.about}</div>
      </div>
      <div className="setting-buttons">
        <Buttons />
      </div>
      {Below && <Below />}
    </div>
  );
}

/** Buttons to pick one value; the chosen one is in the accent color. */
function Choice<T>(props: {
  options: { name: string; value: T }[];
  chosen: T;
  onChoose: (value: T) => void;
  disabled?: boolean;
}) {
  return props.options.map(({ name, value }) => (
    <button
      key={name}
      className={value === props.chosen ? 'selected' : ''}
      aria-pressed={value === props.chosen}
      disabled={props.disabled}
      onClick={() => props.onChoose(value)}
    >
      {name}
    </button>
  ));
}

const ON_OFF = [
  { name: 'On', value: true },
  { name: 'Off', value: false },
];

function InspectionChoice() {
  const on = useTimer((s) => s.inspection);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return <Choice options={ON_OFF} chosen={on} onChoose={setInspection} disabled={!idle} />;
}

function StartChoice() {
  const way = useTimer((s) => s.startWay);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <Choice
      options={[
        { name: 'Hold space', value: 'hold' as const },
        { name: 'Tap space', value: 'tap' as const },
      ]}
      chosen={way}
      onChoose={setStartWay}
      disabled={!idle}
    />
  );
}

function StopChoice() {
  const way = useTimer((s) => s.stopWay);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <Choice
      options={[
        { name: 'Cube solved', value: 'solved' as const },
        { name: 'Press space', value: 'space' as const },
      ]}
      chosen={way}
      onChoose={setStopWay}
      disabled={!idle}
    />
  );
}

function HideTimeChoice() {
  const on = useTimer((s) => s.hideTime);
  return <Choice options={ON_OFF} chosen={on} onChoose={setHideTime} />;
}

function BeepsChoice() {
  const on = useTimer((s) => s.beeps);
  return <Choice options={ON_OFF} chosen={on} onChoose={setBeeps} />;
}

function HelperChoice() {
  const on = useHelper((s) => s.on);
  return <Choice options={ON_OFF} chosen={on} onChoose={setHelper} />;
}

function ColorScrambleChoice() {
  const on = useTimer((s) => s.colorScramble);
  return <Choice options={ON_OFF} chosen={on} onChoose={setColorScramble} />;
}

function ScramblePictureChoice() {
  const on = useTimer((s) => s.scramblePicture);
  return <Choice options={ON_OFF} chosen={on} onChoose={setScramblePicture} />;
}

function ThemeChoice() {
  const theme = useTheme((s) => s.theme);
  const idle = useTimer((s) => s.timer.type === 'idle');
  return (
    <Choice
      options={[
        { name: 'Dark', value: 'dark' as const },
        { name: 'Light', value: 'light' as const },
      ]}
      chosen={theme}
      onChoose={setTheme}
      disabled={!idle}
    />
  );
}

function MarkSolvedButton() {
  const connected = useApp((s) => s.status === 'connected');
  return (
    <button disabled={!connected} onClick={() => void session.markSolved()}>
      Set to solved
    </button>
  );
}
