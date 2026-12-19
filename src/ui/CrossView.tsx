import { crossText } from '../core/cross';
import type { FaceTurn } from '../core/cube';

/** The cross view of the Helper panel: the shortest cross, for white down, green front. */
export function CrossView({ plan }: { plan: FaceTurn[] }) {
  return (
    <div className="f2l-case">
      <h3 className="f2l-heading">
        Cross: {plan.length} {plan.length === 1 ? 'turn' : 'turns'}
      </h3>
      <p className="grey">Hold white down, green front</p>
      <p className="f2l-alg">{crossText(plan)}</p>
    </div>
  );
}
