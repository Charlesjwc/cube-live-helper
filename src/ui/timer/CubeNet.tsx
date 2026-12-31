import { useMemo } from 'react';
import { scrambledState, toFacelets, type Face } from '../../core/cube';
import { GREY_STICKER, STICKER_COLORS, STICKER_LINE } from '../shared/stickerColors';

/** Each side in the order of toFacelets, and where it is: its column and row in the picture. */
const SIDES = [
  { column: 1, row: 0 }, // top
  { column: 2, row: 1 }, // right
  { column: 1, row: 1 }, // front
  { column: 1, row: 2 }, // bottom
  { column: 0, row: 1 }, // left
  { column: 3, row: 1 }, // back
];
/** From one sticker to the next, and from one side to the next. */
const STICKER = 30;
const SIDE = 94;

/**
 * The cube after a scramble, unfolded, with white on top and green in front. Grey while the
 * scramble is being made (null).
 */
export function CubeNet({ scramble }: { scramble: string | null }) {
  const stickers = useMemo(
    () => (scramble === null ? null : ([...toFacelets(scrambledState(scramble))] as Face[])),
    [scramble],
  );
  return (
    <svg
      className="cube-net"
      viewBox="0 0 376 282"
      role="img"
      aria-label="The cube after the scramble, all six sides"
    >
      {Array.from({ length: 54 }, (_, i) => {
        const { column, row } = SIDES[Math.floor(i / 9)];
        const place = i % 9;
        return (
          <rect
            key={i}
            data-color={stickers?.[i] ?? 'grey'}
            x={2 + column * SIDE + (place % 3) * STICKER}
            y={2 + row * SIDE + Math.floor(place / 3) * STICKER}
            width={28}
            height={28}
            rx={4}
            fill={stickers ? STICKER_COLORS[stickers[i]] : GREY_STICKER}
            stroke={STICKER_LINE}
            strokeWidth={2}
          />
        );
      })}
    </svg>
  );
}
