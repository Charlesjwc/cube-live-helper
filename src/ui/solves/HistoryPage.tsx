import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { splitMeans } from '../../core/stats';
import { STAGES, type Stage } from '../../core/stages';
import { formatResult, formatTime } from '../../core/timer';
import { stageTime } from '../../core/timing';
import type { SavedSolve } from '../../data/solve';
import { meanDetails, solveDetails, type DetailBlock } from '../../app/historyDetails';
import { STAGE_NAMES, ownTimeText, rowDate } from '../../app/solveText';
import { goToSolve, solveLink } from '../../app/page';
import { followedScramble, splitHasMistake } from '../../app/solveFacts';
import { missingText } from '../../app/solveReview';
import { setOpenRow } from '../../app/savedSolves';
import { useTimer, type OpenRow } from '../../app/timerStore';
import { uncapitalize } from '../../app/words';
import { AlgLine } from '../shared/AlgLine';
import { ExportButton, ImportButton, ImportMessage } from '../shared/SolveFiles';

const HELP_REST =
  'Times include +2s. Each split column counts only the solves that reached that stage, and ' +
  'skips are left out. The arrow at the end of the row opens the turns of each stage and the time ' +
  'of each pair and OLL step; the pairs and steps leave out resynced solves.';
const HELP_LAST_12 =
  'Your newest 12 solves, minus any DNFs, averaged. It can use fewer than 12. ' + HELP_REST;
const HELP_ALL = 'All your solves, minus any DNFs, averaged. ' + HELP_REST;

const HELP_SCRAMBLE =
  'A check means the solve started from the scramble the app gave. A cross means the cube started ' +
  "differently. A dash means the app can't tell, for example because no cube was connected.";

/** The columns of the table, for the details that go under a row. */
const COLUMNS = 9;

/** Rows drawn at first, and added each time you scroll near the end: drawing thousands is slow. */
const ROWS = 100;
/** How close to the end, in pixels, adds the next rows. */
const NEAR_END = 1500;

/**
 * The History page: every solve's stage times side by side, with the mean of the last 12 and of all
 * solves pinned at the top. The arrow at the end of a row opens its details, one row at a time. A
 * click on a solve opens its page.
 */
export function HistoryPage() {
  const solves = useTimer((s) => s.solves);
  const openRow = useTimer((s) => s.openRow);
  const { rows, addRows, box } = useRowsAsYouScroll(solves.length);
  const toggle = useSteadyToggle(box, openRow);
  return (
    <main className="history-page">
      <div className="history-top">
        <h2 className="page-title">History</h2>
        <span className="history-files">
          <ExportButton name="Export" />
          <ImportButton name="Import" />
        </span>
      </div>
      <ImportMessage />
      <section className="card history-table">
        <div className="history-table-scroll" ref={box} onScroll={addRows}>
          <table className="history-solves">
            <thead>
              <tr>
                <th>Solve</th>
                <th>Time</th>
                {STAGES.map((stage) => (
                  <th key={stage} className="stage-cell">
                    {STAGE_NAMES[stage]}
                  </th>
                ))}
                <th>
                  Scramble <Help text={HELP_SCRAMBLE} />
                </th>
                <th>Date</th>
                <td />
              </tr>
              <MeanRow
                row="last12"
                label="Mean of last 12"
                help={HELP_LAST_12}
                solves={solves}
                newest={12}
                open={openRow === 'last12'}
                toggle={toggle}
              />
              <MeanRow
                row="all"
                label="Mean of all"
                help={HELP_ALL}
                solves={solves}
                open={openRow === 'all'}
                toggle={toggle}
              />
            </thead>
            <tbody>
              {solves.slice(0, rows).map((solve, i) => (
                <SolveRow
                  key={solve.id}
                  solve={solve}
                  number={solves.length - i}
                  open={openRow === solve.id}
                  toggle={toggle}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

type Toggle = (row: OpenRow, arrow: HTMLElement) => void;

/**
 * Opens and closes the details. The arrow you clicked stays where it is on the screen, also when
 * details above it close, and what opens is scrolled into view.
 */
function useSteadyToggle(box: RefObject<HTMLDivElement | null>, openRow: OpenRow | null): Toggle {
  const clicked = useRef<{ arrow: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!clicked.current) return;
    const { arrow, top } = clicked.current;
    clicked.current = null;
    const el = box.current!;
    const inTable = arrow.closest('tbody');
    if (!inTable) return; // the rows of means are always in view
    el.scrollTop += arrow.getBoundingClientRect().top - top;
    const details = inTable.querySelector('.details-row');
    if (!details) return;
    const hidden = details.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
    const head = el.querySelector('thead')!.getBoundingClientRect().bottom;
    const room = arrow.closest('tr')!.getBoundingClientRect().top - head;
    if (hidden > 0) el.scrollTop += Math.min(hidden, Math.max(0, room));
  }, [box, openRow]);
  return useCallback((row, arrow) => {
    clicked.current = { arrow, top: arrow.getBoundingClientRect().top };
    setOpenRow(useTimer.getState().openRow === row ? null : row);
  }, []);
}

/** Drawn again only when it changes: there can be thousands. */
const SolveRow = memo(function SolveRow(props: {
  solve: SavedSolve;
  number: number;
  open: boolean;
  toggle: Toggle;
}) {
  const { solve, number, open, toggle } = props;
  const id = solve.id!;
  return (
    <>
      <tr className="solve-tr" onClick={() => goToSolve(id)}>
        <td>
          {/* A link too, for the keyboard and for opening it in a new tab. */}
          <a href={solveLink(id)} onClick={(e) => e.stopPropagation()}>
            #{number}
          </a>
        </td>
        <td className="solve-tr-time">{formatResult(solve.timeMs, solve.penalty)}</td>
        {STAGES.map((stage) => (
          <StageCell key={stage} solve={solve} stage={stage} />
        ))}
        <ScrambleCell solve={solve} />
        <td>{rowDate(solve.date)}</td>
        <ArrowCell row={id} label={`solve ${number}`} open={open} toggle={toggle} />
      </tr>
      {open && <SolveDetails solve={solve} />}
    </>
  );
});

function ArrowCell(props: { row: OpenRow; label: string; open: boolean; toggle: Toggle }) {
  const { row, label, open, toggle } = props;
  return (
    <td className="arrow-cell">
      <button
        className="row-arrow"
        aria-expanded={open}
        aria-label={`Details of ${label}`}
        onClick={(e) => {
          // Not a click on the row, which opens the solve's page.
          e.stopPropagation();
          toggle(row, e.currentTarget);
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M5 9l7 7 7-7" />
        </svg>
      </button>
    </td>
  );
}

function SolveDetails({ solve }: { solve: SavedSolve }) {
  const blocks = useMemo(() => solveDetails(solve), [solve]);
  const missing = missingText(solve);
  return (
    <DetailsRow blocks={blocks}>
      {missing && <p className={solve.resynced ? 'details-end bad' : 'details-end'}>{missing}</p>}
      <div className="details-end">
        <span className="details-name">
          {followedScramble(solve) === 'other' ? 'Scramble, not followed' : 'Scramble'}
        </span>
        <AlgLine className="details-scramble" moves={solve.scramble.split(' ')} size={20} />
        <button onClick={() => goToSolve(solve.id!)}>Review</button>
      </div>
    </DetailsRow>
  );
}

/** The section under an open row: the blocks side by side, and what comes under them. */
function DetailsRow({ blocks, children }: { blocks: DetailBlock[]; children?: ReactNode }) {
  return (
    <tr className="details-row">
      <td colSpan={COLUMNS}>
        <div className="details">
          {blocks.map(({ name, wrong, turns, rows }, i) => (
            <div key={i} className="details-block">
              <p className="details-head">
                <strong className={wrong ? 'mistake-text' : undefined}>{name}</strong>
                <span className="details-name">{turns}</span>
              </p>
              {rows.map((row) => (
                <p
                  key={row.name}
                  className={`details-line ${row.words.length === 0 ? 'details-line-plain' : ''}`}
                >
                  <span className="details-name">{row.name}</span>
                  <span>
                    {row.words.map(({ text, wrong }, i) => (
                      <span key={i} className={wrong ? 'review-wrong' : ''}>
                        {i > 0 && ', '}
                        {text}
                      </span>
                    ))}
                  </span>
                  <span>{row.time}</span>
                </p>
              ))}
            </div>
          ))}
          {children}
        </div>
      </td>
    </tr>
  );
}

/**
 * How many rows to draw: more as you scroll down. Coming back from a solve's page, you are where
 * you left; otherwise at the top.
 */
function useRowsAsYouScroll(count: number) {
  const box = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const { returnToPlace, historyPlace } = useTimer.getState();
    return { ...(returnToPlace ? historyPlace : { rows: 0, top: 0 }), back: returnToPlace };
  });
  const [rows, setRows] = useState(Math.max(ROWS, start.rows));
  const drawn = useRef(rows);
  useLayoutEffect(() => {
    const el = box.current!;
    // Coming back, the details you had open are open again.
    if (!start.back) setOpenRow(null);
    el.scrollTop = start.top;
    return () => {
      const historyPlace = { rows: drawn.current, top: el.scrollTop };
      useTimer.setState({ historyPlace, returnToPlace: false });
    };
  }, [start]);
  const addRows = () => {
    const el = box.current!;
    if (el.scrollHeight - el.scrollTop - el.clientHeight > NEAR_END) return;
    if (drawn.current >= count) return;
    drawn.current += ROWS;
    setRows(drawn.current);
  };
  // Also when nothing can be scrolled yet, in a very tall or zoomed-out window.
  useLayoutEffect(addRows, [rows, count]);
  useEffect(() => {
    window.addEventListener('resize', addRows);
    return () => window.removeEventListener('resize', addRows);
  });
  return { rows, addRows, box };
}

/** A stage's own time; hovering shows the time so far. A split with a mistake in it is marked. */
function StageCell({ solve, stage }: { solve: SavedSolve; stage: Stage }) {
  const { splits } = solve;
  const split = splits?.[stage] ?? null;
  const mistake = useMemo(() => split && splitHasMistake(solve, stage), [solve, split, stage]);
  const total = split ? `Total so far: ${formatTime(split.at)}` : undefined;
  return (
    <td
      className={`stage-cell ${mistake ? 'mistake-text' : ''}`}
      title={mistake ? `Includes a mistake. ${total}` : total}
    >
      {ownTimeText(stage, splits && stageTime(splits, stage), split, solve.resynced)}
    </td>
  );
}

const SCRAMBLE_MARKS = {
  followed: { mark: '✓', text: 'Followed the given scramble', className: 'scramble-followed' },
  other: { mark: '✕', text: "Didn't follow the given scramble", className: undefined },
  unknown: {
    mark: '—',
    text: 'Not known if it followed the scramble',
    className: 'scramble-unknown',
  },
};

/** Whether the solve started from the scramble the app gave. */
function ScrambleCell({ solve }: { solve: SavedSolve }) {
  const { mark, text, className } = useMemo(
    () => SCRAMBLE_MARKS[followedScramble(solve) ?? 'unknown'],
    [solve],
  );
  return (
    <td title={text}>
      <span role="img" aria-label={text} className={className}>
        {mark}
      </span>
    </td>
  );
}

/** A "?" that explains what is next to it when you hover it. */
function Help({ text }: { text: string }) {
  return (
    <span className="help" tabIndex={0} title={text} aria-label={text}>
      ?
    </span>
  );
}

function MeanRow(props: {
  row: 'last12' | 'all';
  label: string;
  help: string;
  solves: SavedSolve[];
  /** Over how many of the newest solves; without it, over all of them. */
  newest?: number;
  open: boolean;
  toggle: Toggle;
}) {
  const { row, label, help, solves, newest, open, toggle } = props;
  const means = useMemo(() => splitMeans(solves, newest), [solves, newest]);
  const time = (ms: number | null) => (ms === null ? '—' : formatTime(ms));
  return (
    <>
      <tr className="mean-row">
        <th>
          {label} <Help text={help} />
        </th>
        <td>{time(means.time)}</td>
        {STAGES.map((stage) => (
          <td key={stage} className="stage-cell">
            {time(means[stage])}
          </td>
        ))}
        <td />
        <td />
        <ArrowCell row={row} label={uncapitalize(label)} open={open} toggle={toggle} />
      </tr>
      {open && <DetailsRow blocks={meanDetails(solves, newest)} />}
    </>
  );
}
