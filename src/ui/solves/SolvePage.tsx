import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { extraInfo, turnsCopy } from '../../app/extraInfo';
import { currentSolve, onPageChange, replaceWithHistory } from '../../app/page';
import { firstOpen, missingText, reviewSteps } from '../../app/solveReview';
import type { ReviewLine, ReviewPicture, ReviewStep } from '../../app/reviewMain';
import { rowDate, solveText } from '../../app/solveText';
import { backToHistory, changePenalty, removeSolve } from '../../app/savedSolves';
import { useTimer } from '../../app/timerStore';
import { COLOR_NAMES } from '../../core/moves';
import { formatResult, type Penalty } from '../../core/timer';
import { f2lMask, heldStickers } from '../../core/view';
import type { SavedSolve } from '../../data/solve';
import { AlgLine } from '../shared/AlgLine';
import { CubePicture } from '../shared/CubePicture';

/** The page of one solve: its steps on the left, and the chosen one on the right. */
export function SolvePage() {
  const id = useSyncExternalStore(onPageChange, currentSolve);
  const solves = useTimer((s) => s.solves);
  const loaded = useTimer((s) => s.solvesLoaded);
  const index = solves.findIndex((solve) => solve.id === id);
  // Deleted, or an old link: the History page instead. Without an id, another page is on its way.
  const missing = loaded && id !== null && index === -1;
  useEffect(() => {
    if (missing) replaceWithHistory();
  }, [missing]);
  if (index === -1) return <main />;
  return <SolveReview key={id} solve={solves[index]} number={solves.length - index} />;
}

function SolveReview({ solve, number }: { solve: SavedSolve; number: number }) {
  const steps = useMemo(() => reviewSteps(solve), [solve]);
  const [chosen, setChosen] = useState(() => firstOpen(steps));
  const [extra, setExtra] = useState(false);
  const missing = missingText(solve);
  return (
    <main className="solve-page">
      <header className="solve-head">
        <button onClick={backToHistory}>Back to history</button>
        <h2 className="page-title">Solve #{number}</h2>
        <strong className="solve-result">{formatResult(solve.timeMs, solve.penalty)}</strong>
        <span className="solve-date">{rowDate(solve.date)}</span>
        <div className="solve-actions">
          <PenaltyButtons solve={solve} />
          <button
            className={`extra-button ${extra ? 'selected' : ''}`}
            aria-expanded={extra}
            onClick={() => setExtra(!extra)}
          >
            Extra info
          </button>
          <CopyButton label="Copy" text={() => solveText(solve, number)} />
          <DeleteButton solve={solve} />
        </div>
      </header>
      <div className="solve-about">
        <AlgLine className="solve-scramble" moves={solve.scramble.split(' ')} size={24} />
        {missing && <p className={solve.resynced ? 'bad' : ''}>{missing}</p>}
      </div>
      {extra && <ExtraInfo solve={solve} />}
      {steps.length > 0 && (
        <div className="solve-review">
          <nav className="card review-steps" aria-label="Steps">
            {steps.map((step, i) => (
              <button
                key={i}
                className={`review-row ${step.main ? 'review-main' : 'review-part'}`}
                aria-current={i === chosen ? 'step' : undefined}
                onClick={() => setChosen(i)}
              >
                <span>{step.name}</span>
                <span className="review-marks">
                  {step.marks.map((mark) => (
                    <span key={mark.text} className={mark.wrong ? 'review-wrong' : ''}>
                      {mark.text}
                    </span>
                  ))}
                </span>
                <span className="review-time">{step.time}</span>
              </button>
            ))}
          </nav>
          <ChosenStep step={steps[Math.min(chosen, steps.length - 1)]} />
        </div>
      )}
    </main>
  );
}

function ExtraInfo({ solve }: { solve: SavedSolve }) {
  const { facts, lines, note } = useMemo(() => extraInfo(solve), [solve]);
  return (
    <section className="card extra-info" aria-label="Extra info">
      {facts.length > 0 && (
        <p className="extra-facts">
          {facts.map(({ name, value }) => (
            <span key={name}>
              {name} <strong>{value}</strong>
            </span>
          ))}
        </p>
      )}
      {lines.length > 0 && (
        <div className="extra-head">
          <h2>All turns</h2>
          <CopyButton label="Copy turns" text={() => turnsCopy(solve)} />
        </div>
      )}
      {note && <p>{note}</p>}
      {lines.map(({ name, about, moves }, i) => (
        <div key={i} className="extra-line">
          <span>{name}</span>
          <span className="extra-about">{about}</span>
          <span className="extra-moves">{moves.join(' ')}</span>
        </div>
      ))}
    </section>
  );
}

function ChosenStep({ step }: { step: ReviewStep }) {
  const { title, about, picture, lines, verdict, extra, note, parts } = step;
  const wrong = step.marks.some((mark) => mark.wrong);
  return (
    <section className="card review-step" aria-label={title}>
      <div>
        <h3>{title}</h3>
        {about && <p className="review-about">{about}</p>}
      </div>
      <div className="review-body">
        {picture && <StepPicture picture={picture} cross={step.stage === 'cross'} />}
        <div className="review-lines">
          {lines.map((line) => (
            <Line key={line.label} line={line} />
          ))}
          {parts && parts.length > 0 && <Parts parts={parts} />}
          {verdict && <p className={`review-verdict ${wrong ? 'review-wrong' : ''}`}>{verdict}</p>}
          {extra && <Line line={extra} />}
          {note && <p className="review-about">{note}</p>}
        </div>
      </div>
    </section>
  );
}

function StepPicture({ picture, cross }: { picture: ReviewPicture; cross: boolean }) {
  const { state, frame, pairs } = picture;
  return (
    <figure className="step-picture">
      <CubePicture
        stickers={heldStickers(state, frame)}
        mask={pairs && f2lMask(state, frame, pairs)}
        label="The cube at the start of this step, as you hold it"
      />
      <figcaption>
        {cross ? 'White on the bottom' : 'Yellow on top'}, {COLOR_NAMES[frame.F]} in front
      </figcaption>
    </figure>
  );
}

function Line({ line }: { line: ReviewLine }) {
  return (
    <div className="review-line">
      <p>{line.label}</p>
      <AlgLine moves={line.moves} size={34} />
    </div>
  );
}

function Parts({ parts }: { parts: NonNullable<ReviewStep['parts']> }) {
  return (
    <table className="review-parts">
      <tbody>
        {parts.map((part) => (
          <tr key={part.name}>
            <th scope="row">{part.name}</th>
            <td>{part.time}</td>
            <td>{part.moves}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const PENALTIES: { label: string; penalty: Penalty }[] = [
  { label: 'OK', penalty: { plus2s: 0, dnf: false } },
  { label: '+2', penalty: { plus2s: 1, dnf: false } },
  { label: '+4', penalty: { plus2s: 2, dnf: false } },
  { label: 'DNF', penalty: { plus2s: 0, dnf: true } },
];

function PenaltyButtons({ solve }: { solve: SavedSolve }) {
  const { dnf, plus2s } = solve.penalty;
  return PENALTIES.map(({ label, penalty }) => {
    // A DNF counts as one whatever was added to it.
    const chosen = dnf ? penalty.dnf : !penalty.dnf && penalty.plus2s === plus2s;
    return (
      <button
        key={label}
        className={chosen ? 'selected' : ''}
        aria-pressed={chosen}
        onClick={() => void changePenalty(solve.id!, penalty)}
      >
        {label}
      </button>
    );
  });
}

function CopyButton({ label, text }: { label: string; text: () => string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return <button onClick={() => void copy()}>{copied ? 'Copied' : label}</button>;
}

/** Asks first. When the solve is gone, SolvePage goes to History. */
function DeleteButton({ solve }: { solve: SavedSolve }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button onClick={() => setAsking(true)}>Delete</button>;
  return (
    <span className="confirm">
      Delete this solve?
      <button onClick={() => void removeSolve(solve.id!)}>Yes</button>
      <button onClick={() => setAsking(false)}>No</button>
    </span>
  );
}
