import { step, type Penalty, type TimerEffect, type TimerEvent } from '../core/timer';
import { addSolve, deleteSolve, importSolves, listSolves, setPenalty } from '../data/db';
import { exportFileName, exportText } from '../data/export';
import { parseImport } from '../data/import';
import {
  detailedSetting,
  inspectionSetting,
  scramblePictureSetting,
  subSplitsSetting,
} from '../data/settings';
import type { SavedSolve } from '../data/solve';
import { currentPage, goToPage } from './page';
import { newScramble } from './scramble';
import { session } from './session';
import { SolveRecorder } from './solveRecorder';
import { importText } from './solveText';
import { useApp } from './store';
import { useTimer } from './timerStore';

/**
 * Runs the timer: turns key presses into timer events, keeps the digits moving with an animation
 * loop, acts on what the timer says happened (save a solve, new scramble), and does the history
 * actions. It runs on every page; the keys act on the timer only on the timer page.
 */

/** The scramble, date and inspection setting at the moment the solve started. */
let started: { scramble: string; date: number; inspection: boolean } | null = null;
let frame: number | undefined;
/** Follows the cube during a solve (when connected): splits and the stop on the solving turn. */
const recorder = new SolveRecorder();
let scrambleRequest = 0;

/** Start listening to the keyboard and the cube. Returns a function that stops it. */
export function startTimerController(): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    // Esc closes an open cube menu, and then does nothing else.
    if (e.key === 'Escape' && useTimer.getState().cubeMenu) return setCubeMenu(false);
    if (typingInTextField(e)) return;
    const page = currentPage();
    if (e.key === 'Escape' && !e.repeat) {
      if (page === 'history') goToPage('timer');
      if (page === 'solve') backToHistory();
    }
    if (page !== 'timer') return;
    // In Practice there is no timer: space does nothing, and Esc goes back.
    if (useTimer.getState().practice) {
      if (e.code === 'Space') e.preventDefault();
      if (e.key === 'Escape' && !e.repeat) setPractice(false);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      // No solve starts while the scramble is still being made, so every solve has one.
      const { timer, scramble } = useTimer.getState();
      if (timer.type === 'idle' && scramble === null) return;
      send({ type: 'spaceDown', now: performance.now() });
    } else if (e.key === 'Escape' && !e.repeat) {
      send({ type: 'escape', now: performance.now() });
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (typingInTextField(e) || currentPage() !== 'timer') return;
    if (e.code === 'Space') {
      e.preventDefault();
      send({ type: 'spaceUp', now: performance.now() });
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  const stopCube = listenToCube();

  if (useTimer.getState().scramble === null) void makeScramble();
  void reloadSolves();
  keepAnimating();

  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    stopCube();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
}

/** Follow the cube's turns, to record a solve and stop it on the solving turn. */
function listenToCube(): () => void {
  const stopTurns = session.onTurn((e) => {
    if (useTimer.getState().timer.type !== 'running') return;
    const r = recorder.turn(e);
    if (!r) return;
    useTimer.setState({ liveSplits: r.splits, liveSubSplits: r.subSplits });
    if (r.solvedAt !== null) send({ type: 'cubeSolved', at: r.solvedAt });
  });
  const stopResync = session.onResync((cause) => {
    // The recorded turns are incomplete from here on, so the pairs and OLL steps are unknown.
    useTimer.setState({ liveSubSplits: null });
    const running = useTimer.getState().timer.type === 'running';
    if (cause === 'marked') {
      // You said the cube is solved: the app had lost track, so a running solve always ends.
      if (running) send({ type: 'cubeSolved', at: recorder.markSolved(performance.now()) });
      return;
    }
    // The turns made while disconnected have no times, so a cube solved after a reconnect does
    // not stop the timer: you stop it with space.
    const stopIfSolved = cause !== 'reconnect';
    const solvedAt = recorder.resync(useApp.getState().cube, stopIfSolved);
    if (solvedAt !== null && running) send({ type: 'cubeSolved', at: solvedAt });
  });
  // You disconnected, or reconnecting was given up: Practice needs a cube.
  const stopStatus = useApp.subscribe(({ status }) => {
    if (status === 'disconnected' && useTimer.getState().practice) setPractice(false);
  });
  return () => {
    stopTurns();
    stopResync();
    stopStatus();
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
      {
        const { status, cube } = useApp.getState();
        const live = recorder.start(effect.startedAt, status === 'connected', cube);
        useTimer.setState({
          liveSplits: live?.splits ?? null,
          liveSubSplits: live?.subSplits ?? null,
        });
      }
      return;
    case 'solveFinished': {
      const { result } = effect;
      const solve: SavedSolve = {
        format: 2,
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
        lastLayer: null,
        // With the cube followed: its turns, splits, exact time and the space-stop penalty.
        ...recorder.finish(result, useApp.getState().cube),
      };
      // Show the same time and penalty as saved (the cube's exact time, the space-stop penalty).
      useTimer.setState((s) =>
        s.timer.last === result
          ? {
              timer: {
                ...s.timer,
                last: { ...result, timeMs: solve.timeMs, penalty: solve.penalty },
              },
            }
          : {},
      );
      started = null;
      // The shown scramble is used up: start the next one straight away.
      const next = makeScramble();
      try {
        await addSolve(solve);
        useTimer.setState({ saveError: null });
        await reloadSolves();
      } catch (err) {
        console.error('Saving the solve failed', err);
        useTimer.setState({ saveError: `Couldn't save this solve: ${reason(err)}.` });
      }
      await next;
      return;
    }
    case 'solveCancelled':
      started = null;
      recorder.stop();
      useTimer.setState({ liveSplits: null, liveSubSplits: null });
      return;
    case 'inspectionStarted':
      return;
  }
}

export async function makeScramble(): Promise<void> {
  const request = ++scrambleRequest;
  useTimer.setState({ scramble: null, scrambleError: null });
  try {
    const scramble = await newScramble();
    // Only the newest request counts, if two overlap.
    if (request === scrambleRequest) useTimer.setState({ scramble });
  } catch (err) {
    console.error('Making a scramble failed', err);
    if (request === scrambleRequest) {
      useTimer.setState({
        scrambleError: `Couldn't make a scramble: ${reason(err)}. Press New scramble to try again.`,
      });
    }
  }
}

async function reloadSolves(): Promise<void> {
  try {
    useTimer.setState({ solves: await listSolves() });
  } catch (err) {
    console.error('Loading the solves failed', err);
  }
  useTimer.setState({ solvesLoaded: true });
}

export function setInspection(on: boolean): void {
  inspectionSetting.save(on);
  useTimer.setState({ inspection: on });
}

/** Detailed mode: also show the moves you made and how many. Remembered. */
export function setDetailed(on: boolean): void {
  detailedSetting.save(on);
  useTimer.setState({ detailed: on });
}

/** Show the cube after the scramble on the timer page, and remember the choice. */
export function setScramblePicture(on: boolean): void {
  scramblePictureSetting.save(on);
  useTimer.setState({ scramblePicture: on });
}

/** The button of the History page: show the pairs and OLL steps, and remember the choice. */
export function setShowSubSplits(on: boolean): void {
  subSplitsSetting.save(on);
  useTimer.setState({ showSubSplits: on });
}

/** Open or close Practice: the steps without the timer. It needs a connected cube. */
export function setPractice(on: boolean): void {
  const ready =
    useTimer.getState().timer.type === 'idle' && useApp.getState().status === 'connected';
  useTimer.setState({ practice: on && ready });
}

/** Open or close the cube button's menu in the top bar. */
export function setCubeMenu(open: boolean): void {
  useTimer.setState({ cubeMenu: open });
}

export async function changePenalty(id: number, penalty: Penalty): Promise<void> {
  await setPenalty(id, penalty);
  await reloadSolves();
}

/** From a solve's page to History, at the place where you had scrolled to. */
export function backToHistory(): void {
  useTimer.setState({ returnToPlace: true });
  goToPage('history');
}

/** Its page then goes back to History by itself, to the same place. */
export async function removeSolve(id: number): Promise<void> {
  await deleteSolve(id);
  useTimer.setState({ returnToPlace: true });
  await reloadSolves();
}

/** Download every solve as a JSON file. */
export function exportSolves(): void {
  useTimer.setState({ importMessage: null });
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

/** Add the solves of an export file that aren't here yet, and say what happened. */
export async function importFile(file: File): Promise<void> {
  useTimer.setState({ importMessage: null });
  const show = (text: string, error: boolean) =>
    useTimer.setState({ importMessage: { text, error } });
  try {
    const parsed = parseImport(await file.text());
    if (!parsed.ok) {
      const why =
        parsed.reason === 'newer'
          ? 'this file comes from a newer version of the app'
          : "this isn't a file exported by this app";
      show(`Couldn't import: ${why}.`, true);
      return;
    }
    const { added, alreadyHere } = await importSolves(parsed.solves);
    await reloadSolves();
    show(importText(added, alreadyHere), false);
  } catch (err) {
    console.error('Importing the solves failed', err);
    show(`Couldn't import: ${reason(err)}.`, true);
  }
}

function reason(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/\.$/, '');
}
