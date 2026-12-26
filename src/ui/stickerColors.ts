import type { Face } from '../core/cube';

/** The colors of the cube pictures. All other colors are variables in styles.css. */
export const STICKER_COLORS: Record<Face, string> = {
  U: '#f4f6f7', // white
  D: '#ffd21a', // yellow
  F: '#12964b', // green
  B: '#1c5fd0', // blue
  R: '#c8202f', // red
  L: '#f5760a', // orange
};
/** A sticker that doesn't matter for the step. */
export const GREY_STICKER = '#59646e';
/** The lines between the stickers. */
export const STICKER_LINE = '#0b0e11';
