import { useTimer } from '../../app/timerStore';
import { CubeNet } from './CubeNet';

/** The cube after the scramble, to check yours with; nothing when it is off in the settings. */
export function ScramblePicture() {
  const on = useTimer((s) => s.scramblePicture);
  const scramble = useTimer((s) => s.scramble);
  if (!on) return null;
  return (
    <figure className="check-picture scramble-picture">
      <CubeNet scramble={scramble} />
      <figcaption>After the scramble</figcaption>
    </figure>
  );
}
