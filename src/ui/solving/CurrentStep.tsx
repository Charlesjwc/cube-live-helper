import { useHelper } from '../../app/helperStore';
import { useApp } from '../../app/store';
import { useTimer } from '../../app/timerStore';
import { isSolved } from '../../core/cube';
import { LL_FRAMES } from '../../core/moves';
import { heldStickers } from '../../core/view';
import { CubePicture } from '../shared/CubePicture';
import { CrossView } from './CrossView';
import { F2lView } from './F2lView';
import { LastLayerView } from './LastLayerView';
import { PressSpace } from './PressSpace';
import { StepCard } from './StepCard';

/** The card of the step to do now: the cross, a pair, a last-layer case, or why there is none. */
export function CurrentStep() {
  const cube = useApp((s) => s.cube);
  const reconnecting = useApp((s) => s.status === 'reconnecting');
  const practice = useTimer((s) => s.practice);
  const running = useTimer((s) => s.timer.type === 'running');
  const lastLayer = useHelper((s) => s.tracker);
  const f2l = useHelper((s) => s.f2l);
  const cross = useHelper((s) => s.cross);

  if (reconnecting) {
    return (
      <StepCard
        title="Cube disconnected"
        line="Turn any side to wake it. The app reconnects by itself."
      />
    );
  }
  if (!cube) return <StepCard title="Waiting for the cube" />;
  if (running && isSolved(cube)) {
    return (
      <StepCard
        title="Solved"
        picture={<CubePicture stickers={heldStickers(cube, LL_FRAMES[0])} label="A solved cube" />}
        caption="Yellow on top"
      >
        <PressSpace />
      </StepCard>
    );
  }
  if (lastLayer.kind === 'solved') {
    return (
      <StepCard
        title="Solved"
        line={practice ? 'Scramble the cube to practice again' : undefined}
      />
    );
  }
  if (lastLayer.kind !== 'idle') return <LastLayerView tracker={lastLayer} />;
  if (cross.kind === 'cross' && f2l.kind === 'idle') {
    return <CrossView cube={cube} plan={cross.plan} />;
  }
  if (f2l.kind !== 'idle' && f2l.kind !== 'done') return <F2lView tracker={f2l} />;
  // Only after an error in the helper.
  return <StepCard title="Waiting for the cube" />;
}
