import { turnsText } from '../../app/words';
import { CROSS_HOLD, crossText } from '../../core/cross';
import type { CubeState, FaceTurn } from '../../core/cube';
import { heldStickers } from '../../core/view';
import { CubePicture } from '../shared/CubePicture';
import { StepCard } from './StepCard';

/** The cross step: the shortest cross, for white down, green front. */
export function CrossView({ cube, plan }: { cube: CubeState; plan: FaceTurn[] }) {
  return (
    <StepCard
      title={`Cross, ${turnsText(plan.length)}`}
      about="Shortest white cross"
      picture={
        <CubePicture
          stickers={heldStickers(cube, CROSS_HOLD)}
          label="Your cube, white down and green in front"
        />
      }
      caption="White on the bottom"
      front={CROSS_HOLD.F}
      moves={crossText(plan).split(' ')}
    />
  );
}
