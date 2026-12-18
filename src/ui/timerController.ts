import { step, type Penalty, type TimerEffect, type TimerEvent } from '../core/timer';
import { addSolve, deleteSolve, listSolves, setPenalty } from '../data/db';
import { exportFileName, exportText } from '../data/export';
import { saveInspection } from '../data/settings';
import type { SavedSolve } from '../data/solve';
import { newScramble } from './scramble';
import { useTimer } from './timerStore';

/**
 * Runs the timer page: turns key presses into timer events, keeps the digits moving with an
 * animation loop, acts on what the timer says happened (save a solve, new scramble), and does
 * the history actions.
 */

/** The scramble, date and inspection setting at the moment the solve started. */
let started: { scramble: string; date: number; inspection: boolean } | null = null;
let frame: number | undefined;
let scrambleRequest = 0;

/** Start listening to the keyboard. Returns a function that stops it. */
export function startTimerController(): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (typingInTextField(e)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) send({ type: 'spaceDown', now: performance.now() });
    } else if (e.key === 'Escape' && !e.repeat) {
      send({ type: 'escape', now: performance.now() });
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (typingInTextField(e)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      send({ type: 'spaceUp', now: performance.now() });
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);

  if (useTimer.getState().scramble === null) void makeScramble();
  void reloadSolves();
  // Coming back from the debug page during a solve: keep the digits moving.
  keepAnimating();

  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
}

function typingInTextField(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el as HTMLInputElement).type;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(type);
}

/** Give the timer one event and act on what comes out. */
export function send(event: TimerEvent): void {
  const { timer, inspection } = useTimer.getState();
  const { state, effect } = step(timer, event, { inspection });
  useTimer.setState({ timer: state, now: performance.now() });
  if (effect) void onEffect(effect);
  keepAnimating();
}

/** While the timer is moving, send a tick every frame so the digits redraw. */
function keepAnimating(): void {
  const moving = ['holding', 'inspecting', 'ready', 'running'].includes(
    useTimer.getState().timer.type,
  );
  if (!moving || frame !== undefined) return;
  const loop = () => {
    frame = undefined;
    send({ type: 'tick', now: performance.now() });
  };
  frame = requestAnimationFrame(loop);
}

async function onEffect(effect: NonNullable<TimerEffect>): Promise<void> {
  switch (effect.type) {
    case 'solveStarted':
      started = {
        scramble: useTimer.getState().scramble ?? '',
        date: Date.now(),
        inspection: useTimer.getState().inspection,
      };
      return;
    case 'solveFinished': {
      const { result } = effect;
      const solve: SavedSolve = {
        format: 1,
        date: started?.date ?? Date.now(),
        scramble: started?.scramble ?? '',
        inspection: started?.inspection ?? result.inspectionMs !== null,
        inspectionMs: result.inspectionMs,
        penalty: result.penalty,
        timeMs: result.timeMs,
        stoppedBy: result.stoppedBy,
        cubeConnected: false,
        startFacelets: null,
        resynced: false,
        turns: [],
        splits: null,
      };
      started = null;
      // The shown scramble is used up: start the next one straight away.
      const next = makeScramble();
      try {
        await addSolve(solve);
        await reloadSolves();
      } catch (err) {
        console.error('Saving the solve failed', err);
      }
      await next;
      return;
    }
    case 'solveCancelled':
      started = null;
      return;
    case 'inspectionStarted':
      return;
  }
}

export async function makeScramble(): Promise<void> {
  const request = ++scrambleRequest;
  useTimer.setState({ scramble: null });
  try {
    const scramble = await newScramble();
    // Only the newest request counts, if two overlap.
    if (request === scrambleRequest) useTimer.setState({ scramble });
  } catch (err) {
    // Stays on "Generating scramble…"; New scramble tries again.
    console.error('Making a scramble failed', err);
  }
}

async function reloadSolves(): Promise<void> {
  useTimer.setState({ solves: await listSolves() });
}

export function setInspection(on: boolean): void {
  saveInspection(on);
  useTimer.setState({ inspection: on });
}

export function toggleOpen(id: number): void {
  useTimer.setState((s) => ({ openId: s.openId === id ? null : id }));
}

export async function changePenalty(id: number, penalty: Penalty): Promise<void> {
  await setPenalty(id, penalty);
  await reloadSolves();
}

export async function removeSolve(id: number): Promise<void> {
  await deleteSolve(id);
  useTimer.setState((s) => ({ openId: s.openId === id ? null : s.openId }));
  await reloadSolves();
}

/** Download every solve as a JSON file. */
export function exportSolves(): void {
  const now = new Date();
  const blob = new Blob([exportText(useTimer.getState().solves, now)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFileName(now);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
