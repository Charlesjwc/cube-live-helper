import { F2L_GROUP_LABELS } from '../core/algorithms';
import type { CubeState } from '../core/cube';
import { PAIR_NAMES, type PairStatus } from '../core/f2l';
import type { F2lTracker } from '../core/f2lTracker';
import { U_TEXT, type Frame } from '../core/moves';
import { f2lMask, heldStickers } from '../core/view';
import { CubePicture } from './CubePicture';
import { StepCard, firstTurn } from './StepCard';
import { stuckShort, stuckWhere } from '../app/f2lText';

type Shown = Extract<F2lTracker, { kind: 'ready' | 'following' | 'off' }>;
type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Green-red: the edge is in the blue-orange slot." */
const stuckSentence = (p: StuckStatus) =>
  `${capitalize(PAIR_NAMES[p.pair])}: ${stuckWhere(p, 'now')}.`;

/** One other pair on the Other pairs line. */
function otherText(p: PairStatus): string {
  if (p.kind === 'case') return `${PAIR_NAMES[p.pair]} ${p.f2lCase.number} (${p.turns} turns)`;
  if (p.kind === 'stuck') return `${PAIR_NAMES[p.pair]}: ${stuckShort(p)}`;
  return '';
}

/** "Other pairs: ...", or nothing when there are none. */
const othersText = (pairs: PairStatus[]) =>
  pairs.length === 0 ? undefined : `Other pairs: ${pairs.map(otherText).join(' · ')}`;

/** The F2L step: the pair to insert, its case, the hold and the algorithm. */
export function F2lView({ tracker: t }: { tracker: Shown }) {
  if (t.kind === 'off') {
    return (
      <StepCard
        title="Off the algorithm"
        line="Finish this pair your way; the helper picks up when a pair is in, or when you stop turning for 5 seconds."
      />
    );
  }
  const shownPair = t.kind === 'following' ? t.candidates[0].pair : t.suggested;
  const pairTitle = `F2L pair ${t.pairs.filter((p) => p.kind === 'solved').length + 1} of 4`;
  const unsolved = t.pairs.filter((p) => p.kind !== 'solved');
  const solvedPairs = t.pairs.filter((p) => p.kind === 'solved').map((p) => p.pair);

  if (shownPair === null) {
    // No pair is a case: every unsolved pair is stuck.
    const out = t.kind === 'ready' ? t.takeOut : null;
    if (out !== null) {
      return (
        <StepCard
          title={`${pairTitle}, take a piece out`}
          about={`For the ${PAIR_NAMES[out.next]} pair`}
          picture={
            <F2lPicture state={t.state} frame={out.frame} pairs={[...solvedPairs, out.next]} />
          }
          caption="Yellow on top"
          front={out.frame.F}
          topTurn={firstTurn(U_TEXT[out.pre])}
          moves={out.alg.split(' ')}
          bottom={othersText(unsolved.filter((p) => p.pair !== out.next))}
        >
          <p className="step-note">{stuckSentence(t.pairs[out.next] as StuckStatus)}</p>
        </StepCard>
      );
    }
    const first = unsolved.find((p): p is StuckStatus => p.kind === 'stuck');
    return (
      <StepCard
        title={pairTitle}
        line={first && `${stuckSentence(first)} Take it out first.`}
        bottom={othersText(unsolved.filter((p) => p !== first))}
      />
    );
  }

  const { f2lCase, frame, pre, alg } = t.pairs[shownPair] as CaseStatus;
  const group = F2L_GROUP_LABELS[f2lCase.group];
  return (
    <StepCard
      title={`${pairTitle}, ${PAIR_NAMES[shownPair]}`}
      about={`Case ${f2lCase.number}, ${group.charAt(0).toLowerCase()}${group.slice(1)}`}
      picture={<F2lPicture state={t.state} frame={frame} pairs={[...solvedPairs, shownPair]} />}
      caption="Yellow on top"
      front={frame.F}
      topTurn={firstTurn(U_TEXT[pre])}
      moves={alg.split(' ').filter(Boolean)}
      bottom={othersText(unsolved.filter((p) => p.pair !== shownPair))}
    />
  );
}

/** The F2L picture: the pairs in color are the ones already in, and the one shown. */
export function F2lPicture(props: { state: CubeState; frame: Frame; pairs: number[] }) {
  const { state, frame, pairs } = props;
  return (
    <CubePicture
      stickers={heldStickers(state, frame)}
      mask={f2lMask(state, frame, pairs)}
      label="F2L case, as you hold the cube"
    />
  );
}
