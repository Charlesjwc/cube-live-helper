import { useEffect, useRef } from 'react';
import { Alg } from 'cubing/alg';
import { TwistyPlayer } from 'cubing/twisty';
import { F2L_GROUP_LABELS } from '../core/algorithms';
import { PAIR_NAMES, type PairStatus } from '../core/f2l';
import type { F2lTracker } from '../core/f2lTracker';
import { COLOR_NAMES, LL_FRAMES, type Frame } from '../core/moves';
import { PAIRS } from '../core/stages';
import { CORNER_TO_CUBING, EDGE_TO_CUBING } from './toKPattern';

type Shown = Extract<F2lTracker, { kind: 'ready' | 'following' | 'off' }>;
type CaseStatus = Extract<PairStatus, { kind: 'case' }>;
type StuckStatus = Extract<PairStatus, { kind: 'stuck' }>;

const PRE_TEXT = ['', 'U', 'U2', "U'"];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "edge in the green-orange slot", for the Other pairs line. */
function stuckShort(p: StuckStatus): string {
  const slot = (pair: number) => `the ${PAIR_NAMES[pair]} slot`;
  if (p.corner !== null && p.edge !== null) {
    return p.corner === p.edge
      ? `corner and edge in ${slot(p.corner)}`
      : `corner in ${slot(p.corner)}, edge in ${slot(p.edge)}`;
  }
  if (p.corner !== null) return `corner in ${slot(p.corner)}`;
  return `edge in ${slot(p.edge!)}`;
}

/** "Green-red: the edge is in the blue-orange slot. Take it out first." */
function stuckSentence(p: StuckStatus): string {
  const slot = (pair: number) => `the ${PAIR_NAMES[pair]} slot`;
  let where: string;
  if (p.corner !== null && p.edge !== null) {
    where =
      p.corner === p.edge
        ? `the corner and edge are in ${slot(p.corner)}`
        : `the corner is in ${slot(p.corner)} and the edge in ${slot(p.edge)}`;
  } else if (p.corner !== null) {
    where = `the corner is in ${slot(p.corner)}`;
  } else {
    where = `the edge is in ${slot(p.edge!)}`;
  }
  return `${capitalize(PAIR_NAMES[p.pair])}: ${where}. Take it out first.`;
}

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
        Off the algorithm. Finish this pair your way; the helper picks up when a pair is in.
      </p>
    );
  }
  const shownPair = t.kind === 'following' ? t.candidates[0].pair : t.suggested;
  const n = t.pairs.filter((p) => p.kind === 'solved').length + 1;
  const unsolved = t.pairs.filter((p) => p.kind !== 'solved');

  if (shownPair === null) {
    // No pair is a case: every unsolved pair is stuck.
    const first = unsolved.find((p): p is StuckStatus => p.kind === 'stuck');
    return (
      <div className="f2l-case">
        <h3 className="f2l-heading">F2L pair {n} of 4</h3>
        {first && <p className="f2l-stuck">{stuckSentence(first)}</p>}
        <OtherPairs pairs={unsolved.filter((p) => p !== first)} />
      </div>
    );
  }

  const status = t.pairs[shownPair] as CaseStatus;
  const solvedPairs = t.pairs.filter((p) => p.kind === 'solved').map((p) => p.pair);
  const pre = status.pre !== 0 ? `, then ${PRE_TEXT[status.pre]}` : '';
  return (
    <div className="f2l-case">
      <h3 className="f2l-heading">
        F2L pair {n} of 4: {PAIR_NAMES[shownPair]}, case {status.f2lCase.number}
      </h3>
      <p className="grey f2l-group">{F2L_GROUP_LABELS[status.f2lCase.group]}</p>
      <div className="f2l-body">
        <F2lPicture
          pair={shownPair}
          frame={status.frame}
          pre={status.pre}
          alg={status.alg}
          solvedPairs={solvedPairs}
        />
        <div>
          <p className="f2l-hold">
            Front: {COLOR_NAMES[status.frame.F]}
            {pre}
          </p>
          {/* Real spaces between the steps, so copying the algorithm reads right. */}
          <p className="f2l-alg">{status.alg.split(' ').filter(Boolean).join(' ')}</p>
        </div>
      </div>
      <OtherPairs pairs={unsolved.filter((p) => p.pair !== shownPair)} />
    </div>
  );
}

const Y_TEXT = ['', 'y', 'y2', "y'"];

/**
 * The setup that draws the case as you hold it: a whole-cube rotation to the advised hold
 * (cubing.js starts white up, green front; z2 gives yellow up, green front, like our first
 * yellow-up hold), then the U turns and algorithm inverted. Exported for the tests.
 */
export function pictureSetup(frame: Frame, pre: number, alg: string): string {
  const k = LL_FRAMES.findIndex((f) => f.F === frame.F && f.U === frame.U);
  const turns = [PRE_TEXT[pre], alg].filter(Boolean).join(' ');
  return ['z2', Y_TEXT[k], new Alg(turns).invert().toString()].filter(Boolean).join(' ');
}

/**
 * Which pieces are drawn in color: the 4 cross edges, the solved pairs and the shown pair. In
 * cubing.js the mask belongs to the pieces (it moves with them). Exported for the tests.
 */
export function pictureMask(pair: number, solvedPairs: number[]) {
  const colored = [pair, ...solvedPairs];
  const edges = new Set(
    [0, 1, 2, 3, ...colored.map((p) => PAIRS[p][1])].map((e) => EDGE_TO_CUBING[e]),
  );
  const corners = new Set(colored.map((p) => CORNER_TO_CUBING[PAIRS[p][0]]));
  const piece = (on: boolean, facelets: number) => ({
    facelets: Array<'regular' | 'ignored'>(facelets).fill(on ? 'regular' : 'ignored'),
  });
  return {
    orbits: {
      EDGES: { pieces: Array.from({ length: 12 }, (_, i) => piece(edges.has(i), 2)) },
      CORNERS: { pieces: Array.from({ length: 8 }, (_, i) => piece(corners.has(i), 3)) },
      CENTERS: { pieces: Array.from({ length: 6 }, () => piece(true, 4)) },
    },
  };
}

interface PictureProps {
  pair: number;
  frame: Frame;
  pre: number;
  alg: string;
  solvedPairs: number[];
}

/** A small 3D picture of the case as you hold it, drawn by cubing.js's TwistyPlayer. */
export function F2lPicture({ pair, frame, pre, alg, solvedPairs }: PictureProps) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<TwistyPlayer | null>(null);

  useEffect(() => {
    const p = new TwistyPlayer({
      puzzle: '3x3x3',
      visualization: '3D',
      controlPanel: 'none',
      background: 'none',
      hintFacelets: 'none',
      experimentalSetupAlg: '',
      alg: '',
    });
    p.style.width = '100%';
    p.style.height = '100%';
    host.current!.appendChild(p);
    player.current = p;
    return () => {
      p.remove();
      player.current = null;
    };
  }, []);

  const solvedKey = solvedPairs.join(',');
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    p.experimentalSetupAlg = pictureSetup(frame, pre, alg);
    p.experimentalStickeringMaskOrbits = pictureMask(
      pair,
      solvedKey === '' ? [] : solvedKey.split(',').map(Number),
    );
  }, [pair, frame, pre, alg, solvedKey]);

  return (
    <div
      className="f2l-picture"
      ref={host}
      role="img"
      aria-label="F2L case, as you hold the cube"
    />
  );
}
