import { F2L_GROUP_LABELS } from '../core/algorithms';
import type { CubeState } from '../core/cube';
import { PAIR_NAMES, type PairStatus } from '../core/f2l';
import type { F2lTracker } from '../core/f2lTracker';
import { COLOR_NAMES, U_TEXT, type Frame } from '../core/moves';
import { f2lMask, heldStickers } from '../core/view';
import { AlgLine } from './AlgLine';
import { CubePicture } from './CubePicture';
import { stuckShort, stuckWhere } from './f2lText';

type Shown = Extract<F2lTracker, { kind: 'ready' | 'following' | 'off' }>;
type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Green-red: the edge is in the blue-orange slot." */
const stuckSentence = (p: StuckStatus) =>
  `${capitalize(PAIR_NAMES[p.pair])}: ${stuckWhere(p, 'now')}.`;

/** "Front: red, then U": the hold, and the U turn to make first if there is one. */
const holdText = (frame: Frame, pre: number) =>
  `Front: ${COLOR_NAMES[frame.F]}${pre !== 0 ? `, then ${U_TEXT[pre]}` : ''}`;

/** One other pair on the Other pairs line. */
function otherText(p: PairStatus): string {
  if (p.kind === 'case') return `${PAIR_NAMES[p.pair]} ${p.f2lCase.number} (${p.turns} turns)`;
  if (p.kind === 'stuck') return `${PAIR_NAMES[p.pair]}: ${stuckShort(p)}`;
  return '';
}

function OtherPairs({ pairs }: { pairs: PairStatus[] }) {
  if (pairs.length === 0) return null;
  return <p className="f2l-others">Other pairs: {pairs.map(otherText).join(' · ')}</p>;
}

/** The F2L view of the Helper panel: the pair to insert, its case, the hold and the algorithm. */
export function F2lView({ tracker: t }: { tracker: Shown }) {
  if (t.kind === 'off') {
    return (
      <p className="grey off-line">
        Off the algorithm. Finish this pair your way; the helper picks up when a pair is in, or when
        you stop turning for 5 seconds.
      </p>
    );
  }
  const shownPair = t.kind === 'following' ? t.candidates[0].pair : t.suggested;
  const n = t.pairs.filter((p) => p.kind === 'solved').length + 1;
  const unsolved = t.pairs.filter((p) => p.kind !== 'solved');
  const solvedPairs = t.pairs.filter((p) => p.kind === 'solved').map((p) => p.pair);

  if (shownPair === null) {
    // No pair is a case: every unsolved pair is stuck.
    const out = t.kind === 'ready' ? t.takeOut : null;
    if (out !== null) {
      return (
        <div className="f2l-case">
          <h3 className="f2l-heading">F2L pair {n} of 4: take a piece out</h3>
          <p className="f2l-stuck">{stuckSentence(t.pairs[out.next] as StuckStatus)}</p>
          <div className="helper-body">
            <F2lPicture state={t.state} frame={out.frame} pairs={[...solvedPairs, out.next]} />
            <div>
              <p className="f2l-hold">{holdText(out.frame, out.pre)}</p>
              <AlgLine className="f2l-alg" moves={out.alg.split(' ')} size={18} />
            </div>
          </div>
          <OtherPairs pairs={unsolved.filter((p) => p.pair !== out.next)} />
        </div>
      );
    }
    const first = unsolved.find((p): p is StuckStatus => p.kind === 'stuck');
    return (
      <div className="f2l-case">
        <h3 className="f2l-heading">F2L pair {n} of 4</h3>
        {first && <p className="f2l-stuck">{stuckSentence(first)} Take it out first.</p>}
        <OtherPairs pairs={unsolved.filter((p) => p !== first)} />
      </div>
    );
  }

  const status = t.pairs[shownPair] as CaseStatus;
  return (
    <div className="f2l-case">
      <h3 className="f2l-heading">
        F2L pair {n} of 4: {PAIR_NAMES[shownPair]}, case {status.f2lCase.number}
      </h3>
      <p className="grey f2l-group">{F2L_GROUP_LABELS[status.f2lCase.group]}</p>
      <div className="helper-body">
        <F2lPicture state={t.state} frame={status.frame} pairs={[...solvedPairs, shownPair]} />
        <div>
          <p className="f2l-hold">{holdText(status.frame, status.pre)}</p>
          <AlgLine className="f2l-alg" moves={status.alg.split(' ').filter(Boolean)} size={18} />
        </div>
      </div>
      <OtherPairs pairs={unsolved.filter((p) => p.pair !== shownPair)} />
    </div>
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
