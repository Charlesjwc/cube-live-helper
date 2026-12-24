import { CrossView } from './CrossView';
import { F2lView } from './F2lView';
import { LastLayerView } from './LastLayerPanel';
import { useHelper } from './helperStore';
import { useApp } from './store';

/**
 * The Helper panel: before the cross is done the shortest cross (CrossView), during F2L the
 * pair to insert (F2lView), once F2L is done the last-layer view, in the same place (specs
 * docs/specs/v0.4-f2l-panel.md and docs/specs/v0.5-cross-panel.md).
 */
export function HelperPanel() {
  const known = useApp((s) => s.cube !== null);
  const lastLayer = useHelper((s) => s.tracker);
  const f2l = useHelper((s) => s.f2l);
  const cross = useHelper((s) => s.cross);
  let view;
  if (!known) view = <Waiting />;
  else if (lastLayer.kind !== 'idle') view = <LastLayerView />;
  else if (f2l.kind === 'idle')
    view = cross.kind === 'cross' ? <CrossView plan={cross.plan} /> : <Waiting />;
  else if (f2l.kind === 'done') view = <LastLayerView />;
  else view = <F2lView tracker={f2l} />;
  return (
    <div className="panel helper">
      <h2>Helper</h2>
      {view}
    </div>
  );
}

const Waiting = () => <p className="grey">Waiting for the cross</p>;
