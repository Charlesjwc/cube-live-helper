import { CROSS_HOLD, crossText } from '../core/cross';
import type { CubeState, FaceTurn } from '../core/cube';
import { heldStickers } from '../core/view';
import { AlgLine } from './AlgLine';
import { CubePicture } from './CubePicture';

/** The cross view of the Helper panel: the shortest cross, for white down, green front. */
export function CrossView({ cube, plan }: { cube: CubeState; plan: FaceTurn[] }) {
  return (
    <div className="f2l-case">
      <h3 className="f2l-heading">
        Cross: {plan.length} {plan.length === 1 ? 'turn' : 'turns'}
      </h3>
      <p className="grey">Hold white down, green front</p>
      <div className="helper-body">
        <CubePicture
          stickers={heldStickers(cube, CROSS_HOLD)}
          label="Your cube, white down and green in front"
        />
        <div>
          <AlgLine className="f2l-alg" moves={crossText(plan).split(' ')} size={18} />
        </div>
      </div>
    </div>
  );
}
