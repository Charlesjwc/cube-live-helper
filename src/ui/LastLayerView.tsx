import type { Algorithm, Step } from '../core/algorithms';
import { COLOR_NAMES, U_TEXT, parseAlg, userTurnText, type Frame } from '../core/moves';
import { heldStickers } from '../core/view';
import { useHelper } from '../app/helperStore';
import { AlgLine } from './AlgLine';
import { CubePicture } from './CubePicture';

const STEP_NAMES: Record<Step, string> = {
  'oll-edges': 'OLL 1 of 2',
  'oll-corners': 'OLL 2 of 2',
  pll: 'PLL',
};

/** How the undo turns are written: "(yellow on top, red in front)". */
const holdText = (frame: Frame) =>
  `(${COLOR_NAMES[frame.U]} on top, ${COLOR_NAMES[frame.F]} in front)`;

/** A case with its step, as in the heading: "OLL 2 of 2: L (bowtie)". */
const caseName = (a: Algorithm) => `${STEP_NAMES[a.step]}: ${a.label}`;

/**
 * The last-layer view of the Helper panel: the case, how to hold the cube, the algorithm and
 * your progress.
 */
export function LastLayerView() {
  const t = useHelper((s) => s.tracker);
  switch (t.kind) {
    case 'idle':
      return <p className="grey">Waiting for F2L</p>;
    case 'off':
      return (
        <p className="grey off-line">
          Off the algorithm. Finish this step your way; the helper picks up when F2L is solved
          again, or when you stop turning for 5 seconds.
        </p>
      );
    case 'aligned':
      return <p className="ll-done">Last layer done: finish with {U_TEXT[t.auf]}</p>;
    case 'solved':
      return <p className="ll-done">Solved</p>;
    case 'ready':
    case 'following': {
      const frame = t.kind === 'ready' ? t.advice.frame : t.frames[0];
      const steps = parseAlg(t.algorithm.alg, frame).steps;
      const done = t.kind === 'ready' ? 0 : t.done;
      const next = t.kind === 'following' ? done : null;
      const front = COLOR_NAMES[frame.F];
      const auf = t.kind === 'ready' && t.advice.auf !== 0 ? `, then ${U_TEXT[t.advice.auf]}` : '';
      return (
        <div className="ll-case">
          <h3 className="ll-heading">
            {STEP_NAMES[t.algorithm.step]}: {t.algorithm.label}
          </h3>
          {'why' in t.rec && <p className="grey ll-why">{t.rec.why}</p>}
          <div className="helper-body">
            <CubePicture
              stickers={heldStickers(t.look.readyState, frame)}
              label="The case, as you hold the cube"
            />
            <div>
              <p className="ll-hold">
                Front: {front}
                {auf}
              </p>
              <AlgLine
                className="ll-alg"
                moves={steps.map((step, i) => ({
                  text: step.text,
                  className: i < done ? 'step-done' : i === next ? 'step-next' : 'step',
                }))}
                size={18}
              />
              <p className="ll-count">
                {done} / {steps.length}
              </p>
            </div>
          </div>
          {t.wrong && (
            <div className="ll-wrong">
              <p>
                {t.wrong.otherCase
                  ? `That is the ${caseName(t.wrong.otherCase)} algorithm; this case is ${caseName(t.algorithm)}`
                  : 'Wrong turn'}{' '}
                {holdText(frame)}. Undo with:
              </p>
              <AlgLine moves={t.wrong.undo.map((turn) => userTurnText(turn, frame))} size={16} />
            </div>
          )}
        </div>
      );
    }
  }
}
