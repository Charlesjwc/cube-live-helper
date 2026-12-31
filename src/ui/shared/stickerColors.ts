import type { Face } from '../../core/cube';

/** The colors of the cube pictures. All other colors are variables in styles/shared.css. */
export const STICKER_COLORS: Record<Face, string> = {
  U: '#f4f6f7', // white
  D: '#ffd21a', // yellow
  F: '#12964b', // green
  B: '#1c5fd0', // blue
  R: '#c8202f', // red
  L: '#f5760a', // orange
};
/** The color to hold in front, as a background with readable text on it. */
export function holdColors(front: Face): { background: string; color: string } {
  if (front === 'L') return { background: STICKER_COLORS.L, color: '#1a0d00' };
  // A darker green, so white is readable on it.
  return { background: front === 'F' ? '#0c7a3b' : STICKER_COLORS[front], color: '#ffffff' };
}
/** A sticker that doesn't matter for the step. */
export const GREY_STICKER = '#59646e';
/** The lines between the stickers. */
export const STICKER_LINE = '#0b0e11';
