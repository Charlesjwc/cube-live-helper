import type { Face } from '../../core/cube';
import type { View } from '../../core/view';
import { GREY_STICKER, STICKER_COLORS, STICKER_LINE } from './stickerColors';

type Point = readonly [x: number, y: number];

// The picture is a slanted grid. Each step is one sticker: along the front, going back, and down.
const ACROSS: Point = [57, 13];
const BACK: Point = [38, -25];
const DOWN: Point = [0, 66];
/** The corner where the top, the front and the left side meet, and the one at the front-right. */
const FRONT_LEFT: Point = [8, 88];
const FRONT_RIGHT = move(FRONT_LEFT, ACROSS, 3);

function move([x, y]: Point, [dx, dy]: Point, times = 1): Point {
  return [x + dx * times, y + dy * times];
}

/** Each side: where its first sticker starts, and the steps along a row and to the next row. */
const SIDES: { side: keyof View<unknown>; start: Point; column: Point; row: Point }[] = [
  { side: 'top', start: move(FRONT_LEFT, BACK, 3), column: ACROSS, row: move([0, 0], BACK, -1) },
  { side: 'front', start: FRONT_LEFT, column: ACROSS, row: DOWN },
  { side: 'right', start: FRONT_RIGHT, column: BACK, row: DOWN },
];

/** The four corners of sticker `i` of a side, for an SVG polygon. */
function corners(i: number, { start, column, row }: (typeof SIDES)[number]): string {
  const a = move(move(start, column, i % 3), row, Math.floor(i / 3));
  const b = move(a, column);
  return [a, b, move(b, row), move(a, row)].map((point) => point.join(',')).join(' ');
}

interface Props {
  stickers: View<Face>;
  /** True for the stickers drawn in color, the others are grey. Left out: all in color. */
  mask?: View<boolean>;
  /** What it shows, for screen readers. */
  label: string;
}

/** A picture of the cube the way you hold it: the top, the front and the right side. */
export function CubePicture({ stickers, mask, label }: Props) {
  return (
    <svg className="cube-picture" viewBox="0 0 300 330" role="img" aria-label={label}>
      {SIDES.flatMap((place) =>
        stickers[place.side].map((color, i) => {
          const inColor = mask?.[place.side][i] ?? true;
          return (
            <polygon
              key={place.side + i}
              data-sticker={`${place.side}-${i}`}
              data-color={inColor ? color : 'grey'}
              points={corners(i, place)}
              fill={inColor ? STICKER_COLORS[color] : GREY_STICKER}
              stroke={STICKER_LINE}
              strokeWidth={4}
              strokeLinejoin="round"
            />
          );
        }),
      )}
    </svg>
  );
}
