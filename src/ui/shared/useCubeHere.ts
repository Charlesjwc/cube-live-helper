import { useApp } from '../../app/store';

/** Whether there is a cube to help with; one that is reconnecting counts. */
export const useCubeHere = () =>
  useApp((s) => s.status === 'connected' || s.status === 'reconnecting');
