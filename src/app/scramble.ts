import { randomScrambleForEvent } from 'cubing/scramble';

/** A random-state 3x3 scramble from cubing.js, as text such as "R U2 F' ...". */
export async function newScramble(): Promise<string> {
  return (await randomScrambleForEvent('333')).toString();
}
