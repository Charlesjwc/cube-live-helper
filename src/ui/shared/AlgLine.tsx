import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';

/** One written move, with a class for how far you are. */
export interface Move {
  text: string;
  className?: string;
}

interface Props {
  moves: readonly (string | Move)[];
  /** The largest text size, in px. */
  size: number;
  className?: string;
  /** A short label on the same line, such as "Standard (7):". Longer words go in their own text. */
  label?: string;
}

/** Makes the text as large as fits: as the box says, or smaller by the ratio it is too wide. */
function fit(box: HTMLElement, text: HTMLElement): void {
  text.style.fontSize = '1em';
  const ratio = box.clientWidth / text.getBoundingClientRect().width;
  // No width: the line isn't on screen.
  if (ratio > 0 && ratio < 1) text.style.fontSize = `${ratio}em`;
}

/**
 * An algorithm, a scramble or a row of turns: always on one line. When it is too wide for its box
 * the text gets smaller instead of wrapping.
 */
export function AlgLine({ moves, size, className = '', label }: Props) {
  const box = useRef<HTMLParagraphElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  // After every change of the text, before it is drawn.
  useLayoutEffect(() => fit(box.current!, text.current!));

  // And when the box gets another width, or the font has loaded.
  useEffect(() => {
    let shown = true;
    const again = () => {
      if (shown) fit(box.current!, text.current!);
    };
    const observer = new ResizeObserver(again);
    observer.observe(box.current!);
    void document.fonts.ready.then(again);
    // The bold of the next move loads only once a move is bold.
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      shown = false;
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, []);

  return (
    // The box keeps the largest size, so its height stays the same when the text gets smaller.
    // Otherwise a scrollbar could come and go, and the text with it.
    <p className={`alg-line ${className}`} style={{ fontSize: size }} ref={box}>
      <span ref={text}>
        {label && `${label} `}
        {moves.map((move, i) => {
          const { text: written, className: step } =
            typeof move === 'string' ? { text: move, className: undefined } : move;
          return (
            <Fragment key={i}>
              {/* A real space between moves, so copying the algorithm reads right. */}
              {i > 0 && ' '}
              {step ? <span className={step}>{written}</span> : written}
            </Fragment>
          );
        })}
      </span>
    </p>
  );
}
