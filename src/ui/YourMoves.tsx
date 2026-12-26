import { AlgLine } from './AlgLine';

/**
 * Your moves in a review. A bare "Yours (9):" is on the line with the moves; with more words, such
 * as "Yours (8), as short as the standard:", the moves are on their own line below, so that only
 * they get smaller when they don't fit.
 */
export function YourMoves({ label, moves }: { label: string; moves: string[] }) {
  const short = !label.includes(',');
  return (
    <>
      {!short && <p>{label}</p>}
      <AlgLine label={short ? label : undefined} moves={moves} size={13} />
    </>
  );
}
