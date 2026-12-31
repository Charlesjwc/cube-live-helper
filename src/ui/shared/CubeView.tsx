import { useEffect, useRef } from 'react';
import { Alg } from 'cubing/alg';
import { cube3x3x3 } from 'cubing/puzzles';
import { experimentalSolve3x3x3IgnoringCenters } from 'cubing/search';
import { TwistyPlayer } from 'cubing/twisty';
import { formatFaceTurn, isSolved, type CubeState } from '../../core/cube';
import { session, type ViewEvent } from '../../app/session';
import { toKPattern } from './toKPattern';

/**
 * The live 3D cube, drawn by cubing.js's TwistyPlayer.
 *
 * TwistyPlayer always shows "a setup, then an algorithm". So:
 * - To show any state, we ask cubing.js's solver for a solution of it and use the solution
 *   played backwards as the setup (backwards from solved = that state).
 * - Each live turn is added to the algorithm with an animation.
 * - Every 100 turns we fold the turns into the setup, so the algorithm stays short.
 */
const FOLD_AFTER = 100;

export function CubeView() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const player = new TwistyPlayer({
      puzzle: '3x3x3',
      background: 'none',
      controlPanel: 'none',
      hintFacelets: 'floating',
      tempoScale: 4,
      visualization: '3D',
      experimentalSetupAlg: '',
      alg: '',
    });
    player.style.width = '100%';
    player.style.height = '100%';
    host.current!.appendChild(player);

    let setup = new Alg();
    let turns: string[] = [];
    // Work happens one step at a time, in order: a turn must not be animated before the
    // (slower) solver has finished setting up the state it applies to.
    let queue: Promise<void> = Promise.resolve();

    const showState = async (state: CubeState) => {
      if (isSolved(state)) {
        setup = new Alg();
      } else {
        const kpuzzle = await cube3x3x3.kpuzzle();
        const solution = await experimentalSolve3x3x3IgnoringCenters(toKPattern(kpuzzle, state));
        setup = solution.invert();
      }
      turns = [];
      player.experimentalSetupAlg = setup;
      player.alg = '';
    };

    const addTurn = (text: string) => {
      turns.push(text);
      if (turns.length >= FOLD_AFTER) {
        setup = setup.concat(new Alg(turns.join(' ')));
        turns = [];
        player.experimentalSetupAlg = setup;
        player.alg = '';
      } else {
        player.experimentalAddMove(text, { cancel: false });
      }
    };

    const onView = (e: ViewEvent) => {
      queue = queue
        .then(() => (e.type === 'reset' ? showState(e.state) : addTurn(formatFaceTurn(e.turn))))
        .catch((err) => console.error('3D cube update failed', err));
    };
    const stop = session.onView(onView);
    return () => {
      stop();
      player.remove();
    };
  }, []);

  return <div className="cube-view" ref={host} />;
}
