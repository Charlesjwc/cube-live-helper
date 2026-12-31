import type { Algorithm, Step } from '../../core/algorithms';
import { COLOR_NAMES, U_TEXT, parseAlg, userTurnText, type Frame } from '../../core/moves';
import type { Tracker, Wrong } from '../../core/tracker';
import { heldStickers } from '../../core/view';
import { AlgLine } from '../shared/AlgLine';
import { CubePicture } from '../shared/CubePicture';
import { StepCard, firstTurn } from './StepCard';

const STEP_NAMES: Record<Step, string> = {
  'oll-edges': 'OLL 1 of 2',
  'oll-corners': 'OLL 2 of 2',
  pll: 'PLL',
};

/** A case with its step, inside a sentence: "OLL 2 of 2: L (bowtie)". */
const caseName = (a: Algorithm) => `${STEP_NAMES[a.step]}: ${a.label}`;

type Shown = Extract<Tracker, { kind: 'ready' | 'following' | 'off' | 'aligned' }>;

/** The last-layer step: the case, how to hold the cube, the algorithm and your progress. */
export function LastLayerView({ tracker: t }: { tracker: Shown }) {
  if (t.kind === 'off') {
    return (
      <StepCard
        title="Off the algorithm"
        line="Finish this step your way; the helper picks up when F2L is solved again, or when you stop turning for 5 seconds."
      />
    );
  }
  if (t.kind === 'aligned') {
    return <StepCard title="Last turn" topTurn={{ name: 'Turn the top', turn: U_TEXT[t.auf] }} />;
  }
  const ready = t.kind === 'ready';
  const frame = ready ? t.advice.frame : t.frames[0];
  const steps = parseAlg(t.algorithm.alg, frame).steps;
  const done = ready ? 0 : t.done;
  const next = ready ? null : done;
  const progress = `${done} of ${steps.length} turns done`;
  const undoHold = `Undo turns are for ${COLOR_NAMES[frame.F]} in front, ${COLOR_NAMES[frame.U]} on top`;
  return (
    <StepCard
      title={`${STEP_NAMES[t.algorithm.step]}, ${t.algorithm.label}`}
      about={'why' in t.rec ? t.rec.why : undefined}
      picture={
        <CubePicture
          stickers={heldStickers(t.look.readyState, frame)}
          label="The case, as you hold the cube"
        />
      }
      caption="Yellow on top"
      front={frame.F}
      topTurn={
        ready ? firstTurn(U_TEXT[t.advice.auf]) : { name: 'Turn the top first', none: 'Done' }
      }
      moves={steps.map((step, i) => ({
        text: step.text,
        className: i < done ? 'step-done' : i === next ? 'step-next' : undefined,
      }))}
      bottom={t.wrong ? `${progress}. ${undoHold}` : progress}
    >
      {t.wrong && <WrongTurn wrong={t.wrong} algorithm={t.algorithm} frame={frame} />}
    </StepCard>
  );
}

/** The bar after a wrong turn: what is wrong, and the turns that undo it. */
function WrongTurn(props: { wrong: Wrong; algorithm: Algorithm; frame: Frame }) {
  const { wrong, algorithm, frame } = props;
  return (
    <div className="step-wrong" role="alert">
      {wrong.otherCase ? (
        <span>
          That is the {caseName(wrong.otherCase)} algorithm; this case is {caseName(algorithm)}
        </span>
      ) : (
        <strong>Wrong turn</strong>
      )}
      <span className="step-undo">Undo with</span>
      <AlgLine moves={wrong.undo.map((turn) => userTurnText(turn, frame))} size={46} />
    </div>
  );
}
