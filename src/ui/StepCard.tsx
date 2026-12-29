import type { ReactNode } from 'react';
import { restartHelper } from '../app/helperController';
import { session } from '../app/session';
import { useApp } from '../app/store';
import type { Face } from '../core/cube';
import { COLOR_NAMES } from '../core/moves';
import { AlgLine, type Move } from './AlgLine';
import { holdColors } from './stickerColors';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface Props {
  title: string;
  /** Grey, to the right of the title. */
  about?: string;
  /** For a step without an algorithm: one line that says what to do. */
  line?: string;
  picture?: ReactNode;
  /** Under the picture: which color is on top or at the bottom. */
  caption?: string;
  /** The color to hold in front. */
  front?: Face;
  /** The U turn block: its name, and the turn or, in grey, why there is none. */
  topTurn?: { name: string; turn: string } | { name: string; none: string };
  moves?: readonly (string | Move)[];
  /** Under the algorithm: where a stuck piece is, or the wrong turn bar. */
  children?: ReactNode;
  /** At the bottom left. */
  bottom?: string;
}

/** The step to do now, the same for every step: how to hold the cube, the algorithm, and help. */
export function StepCard(props: Props) {
  const { title, about, line, picture, caption, front, topTurn, moves, children, bottom } = props;
  const connected = useApp((s) => s.status === 'connected');
  return (
    <section className="step-card" aria-label="Next step">
      <div className="step-head">
        <h2 className="step-title">{title}</h2>
        {about && <span className="step-about">{about}</span>}
      </div>
      <div className="step-body">
        {picture && (
          <figure className="step-picture">
            {picture}
            <figcaption>{caption}</figcaption>
          </figure>
        )}
        <div className="step-do">
          {line && <p className="step-line">{line}</p>}
          {(front || topTurn) && (
            <div className="step-blocks">
              {front && (
                <div className="step-block step-front" style={holdColors(front)}>
                  <div>Hold in front</div>
                  <strong>{capitalize(COLOR_NAMES[front])}</strong>
                </div>
              )}
              {topTurn && <TopTurn {...topTurn} />}
            </div>
          )}
          {moves && <AlgLine className="step-alg" moves={moves} size={104} />}
          {children}
        </div>
      </div>
      <div className="step-foot">
        <span className="step-bottom">{bottom}</span>
        <button disabled={!connected} onClick={restartHelper}>
          Start this step over
        </button>
        <button disabled={!connected} onClick={() => void session.markSolved()}>
          My cube is solved
        </button>
      </div>
    </section>
  );
}

function TopTurn(props: NonNullable<Props['topTurn']>) {
  const turn = 'turn' in props;
  return (
    <div className={`step-block step-turn ${turn ? '' : 'step-no-turn'}`}>
      <div>{props.name}</div>
      <strong>{turn ? props.turn : props.none}</strong>
    </div>
  );
}

/** The block of the U turn to make first: "U2", or an empty text when there is none. */
export const firstTurn = (text: string): NonNullable<Props['topTurn']> => {
  const name = 'Turn the top first';
  return text ? { name, turn: text } : { name, none: 'Not needed' };
};
