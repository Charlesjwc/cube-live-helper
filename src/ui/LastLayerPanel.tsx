import { Fragment } from 'react';
import type { Algorithm, Step } from '../core/algorithms';
import { lastLayerSides, lastLayerTop, type Auf } from '../core/cases';
import type { CubeState, Face, FaceTurn } from '../core/cube';
import { COLOR_NAMES, parseAlg, userTurnText, type Frame } from '../core/moves';
import type { Tracker } from '../core/tracker';
import { useHelper } from './helperStore';
import { useApp } from './store';

/** The "Last layer" panel: the case, how to hold the cube, the algorithm and your progress. */
export function LastLayerPanel() {
  const tracker = useHelper((s) => s.tracker);
  const known = useApp((s) => s.cube !== null);
  return (
    <div className="panel last-layer">
      <h2>Last layer</h2>
      {known ? <TrackerView tracker={tracker} /> : <p className="grey">Waiting for F2L</p>}
    </div>
  );
}

const STEP_NAMES: Record<Step, string> = {
  'oll-edges': 'OLL 1 of 2',
  'oll-corners': 'OLL 2 of 2',
  pll: 'PLL',
};

const AUF_TEXT: Record<Auf, string> = { 0: '', 1: 'U', 2: 'U2', 3: "U'" };

const undoText = (undo: FaceTurn[], frame: Frame) =>
  undo.map((t) => userTurnText(t, frame)).join(' ');

/** How the undo turns are written: "(yellow on top, red in front)". */
const holdText = (frame: Frame) =>
  `(${COLOR_NAMES[frame.U]} on top, ${COLOR_NAMES[frame.F]} in front)`;

/** A case with its step, as in the heading: "OLL 2 of 2: L (bowtie)". */
const caseName = (a: Algorithm) => `${STEP_NAMES[a.step]}: ${a.label}`;

function TrackerView({ tracker: t }: { tracker: Tracker }) {
  switch (t.kind) {
    case 'idle':
      return <p className="grey">Waiting for F2L</p>;
    case 'off':
      return (
        <p className="grey off-line">
          Off the algorithm. Finish this step your way; the helper picks up when F2L is solved
          again.
        </p>
      );
    case 'aligned':
      return <p className="ll-done">Last layer done: finish with {AUF_TEXT[t.auf]}</p>;
    case 'solved':
      return <p className="ll-done">Solved</p>;
    case 'ready':
    case 'following': {
      const frame = t.kind === 'ready' ? t.advice.frame : t.frames[0];
      const steps = parseAlg(t.algorithm.alg, frame).steps;
      const done = t.kind === 'ready' ? 0 : t.done;
      const front = COLOR_NAMES[frame.F];
      const auf =
        t.kind === 'ready' && t.advice.auf !== 0 ? `, then ${AUF_TEXT[t.advice.auf]}` : '';
      return (
        <div className="ll-case">
          <h3 className="ll-heading">
            {STEP_NAMES[t.algorithm.step]}: {t.algorithm.label}
          </h3>
          {'why' in t.rec && <p className="grey ll-why">{t.rec.why}</p>}
          <div className="ll-body">
            <TopView state={t.look.current} front={frame.F} />
            <div>
              <p className="ll-hold">
                Front: {front}
                {auf}
              </p>
              <p className="ll-alg">
                {steps.map((s, i) => (
                  <Fragment key={i}>
                    {/* A real space between steps, so copying the algorithm reads right. */}
                    {i > 0 && ' '}
                    <span
                      className={
                        i < done
                          ? 'step-done'
                          : i === done && t.kind === 'following'
                            ? 'step-next'
                            : 'step'
                      }
                    >
                      {s.text}
                    </span>
                  </Fragment>
                ))}
              </p>
              <p className="ll-count">
                {done} / {steps.length}
              </p>
            </div>
          </div>
          {t.wrong &&
            (t.wrong.otherCase ? (
              <p className="ll-other">
                That is the {caseName(t.wrong.otherCase)} algorithm; this case is{' '}
                {caseName(t.algorithm)}. Undo with {undoText(t.wrong.undo, frame)} {holdText(frame)}
              </p>
            ) : (
              <p className="ll-wrong">
                Wrong turn: undo with {undoText(t.wrong.undo, frame)} {holdText(frame)}
              </p>
            ))}
        </div>
      );
    }
  }
}

const STICKER_COLORS: Record<Face, string> = {
  U: '#ffffff',
  D: '#ffd500',
  F: '#009b48',
  B: '#0045ad',
  R: '#b71234',
  L: '#ff5800',
};

const SIZE = 120;
const BAR = 10; // side sticker thickness
const GAP = 3;
const GRID = SIZE - 2 * (BAR + GAP); // the 3x3 top
const CELL = (GRID - 2 * GAP) / 3;
const START = BAR + GAP;

/** The flat picture of the top layer: 9 top stickers and the 12 side stickers around them. */
export function TopView({ state, front }: { state: CubeState; front: Face }) {
  const top = lastLayerTop(state, front);
  const [f, r, b, l] = lastLayerSides(state, front);
  const at = (i: number) => START + i * (CELL + GAP);
  const rects: { x: number; y: number; w: number; h: number; color: Face; key: string }[] = [];
  top.forEach((color, i) => {
    rects.push({ x: at(i % 3), y: at(Math.floor(i / 3)), w: CELL, h: CELL, color, key: `t${i}` });
  });
  for (let i = 0; i < 3; i++) {
    // Front, at the bottom: left to right as you face it.
    rects.push({ x: at(i), y: SIZE - BAR, w: CELL, h: BAR, color: f[i], key: `f${i}` });
    // Right side: facing it, left to right runs from the front (bottom) to the back (top).
    rects.push({ x: SIZE - BAR, y: at(2 - i), w: BAR, h: CELL, color: r[i], key: `r${i}` });
    // Back, at the top: facing it, left to right runs from right to left in the picture.
    rects.push({ x: at(2 - i), y: 0, w: CELL, h: BAR, color: b[i], key: `b${i}` });
    // Left side: facing it, left to right runs from the back (top) to the front (bottom).
    rects.push({ x: 0, y: at(i), w: BAR, h: CELL, color: l[i], key: `l${i}` });
  }
  return (
    <svg
      className="top-view"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label="Top layer, front at the bottom"
    >
      <rect width={SIZE} height={SIZE} fill="#333" rx={4} />
      {rects.map((s) => (
        <rect
          key={s.key}
          data-sticker={s.key}
          data-color={s.color}
          x={s.x}
          y={s.y}
          width={s.w}
          height={s.h}
          fill={STICKER_COLORS[s.color]}
          rx={2}
        />
      ))}
    </svg>
  );
}
