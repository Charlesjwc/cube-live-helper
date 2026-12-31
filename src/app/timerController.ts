import { applyTurn, type CubeState } from '../core/cube';
import { invertTurns } from '../core/moves';
import { beepsDue, step, type TimerEffect, type TimerEvent } from '../core/timer';
import { addSolve } from '../data/db';
import type { SavedSolve } from '../data/solve';
import { beep } from './beep';
import { currentPage, goToPage } from './page';
import { newScramble } from './scramble';
import { followScramble } from './scrambleFollower';
import { session, type TurnEvent } from './session';
import { SolveRecorder } from './solveRecorder';
import { cubeKnown, useApp } from './store';
import { useTimer } from './timerStore';
import { backToHistory, reason, reloadSolves, setOpenRow } from './savedSolves';

/**
 * Runs the timer: turns key presses into timer events, keeps the digits moving with an animation
 * loop, and acts on what the timer says happened (save a solve, new scramble). It runs on every page;
 * the keys act on the timer only on the timer page. What you do with saved solves is in savedSolves.ts.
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
      if (page === 'history') {
        // First the details of a row, if they are open.
        if (useTimer.getState().openRow !== null) setOpenRow(null);
        else goToPage('timer');
      }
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
  const stopScramble = followScramble();

  if (useTimer.getState().scramble === null) void makeScramble();
  void reloadSolves();
  keepAnimating();

  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    stopCube();
    stopScramble();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
}

/** Follow the cube's turns, to record a solve and stop it on the solving turn. */
function listenToCube(): () => void {
  const record = (e: TurnEvent) => {
    const r = recorder.turn(e);
    if (!r) return;
    showLive(r);
    if (r.solvedAt !== null) send({ type: 'cubeSolved', at: r.solvedAt });
  };
  const running = () => useTimer.getState().timer.type === 'running';
  const stopTurns = session.onTurn((e) => {
    if (running()) return record(e);
    const { type } = useTimer.getState().timer;
    if (type === 'idle') return;
    // Without a time it is a turn whose message was lost, maybe one of the scramble.
    if (e.hostTime === null) return;
    // As with the keys, a solve only starts on the timer page.
    if (type === 'tapped' && currentPage() !== 'timer') return;
    // A DNF during inspection, or the turn that starts the solve. That one is recorded too, from
    // the cube before it.
    const before = e.state && invertTurns([e.turn]).reduce(applyTurn, e.state);
    send({ type: 'turn', at: e.hostTime }, before);
    if (running()) record(e);
  });
  const stopResync = session.onResync((cause) => {
    // The recorded turns are incomplete from here on, so the pairs and OLL steps are unknown.
    useTimer.setState({ liveSubSplits: null });
    if (cause === 'marked') {
      // You said the cube is solved: the app had lost track, so a running solve always ends.
      if (running()) {
        send({ type: 'cubeSolved', at: recorder.markSolved(performance.now()), marked: true });
      }
      return;
    }
    // The turns made while disconnected have no times, so a cube solved after a reconnect does
    // not stop the timer: you stop it with space.
    const stopIfSolved = cause !== 'reconnect';
    const solvedAt = recorder.resync(useApp.getState().cube, stopIfSolved);
    if (solvedAt === null || !running()) return;
    // The stages of the missed turn, for when the timer goes on until you press space.
    showLive(recorder.live());
    send({ type: 'cubeSolved', at: solvedAt });
  });
  // You disconnected, or reconnecting was given up: Practice needs a cube.
  const stopStatus = useApp.subscribe((app) => {
    const { practice, timer } = useTimer.getState();
    if (app.status === 'disconnected' && practice) setPractice(false);
    if (timer.type === 'tapped' && !cubeKnown(app)) send({ type: 'cubeLost' });
  });
  return () => {
    stopTurns();
    stopResync();
    stopStatus();
  };
}

/** Show the stages so far; without them, only the time. */
function showLive(live: ReturnType<SolveRecorder['live']> | null): void {
  useTimer.setState({
    liveSplits: live?.splits ?? null,
    liveSubSplits: live?.subSplits ?? null,
    livePllTurn: live?.pllTurn ?? '',
  });
}

function typingInTextField(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el as HTMLInputElement).type;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(type);
}

/**
 * Give the timer one event and act on what comes out. `cube` is the cube a solve starts from, when
 * this event starts one.
 */
export function send(event: TimerEvent, cube = useApp.getState().cube): void {
  const { timer, now: before, inspection, startWay, stopWay, beeps } = useTimer.getState();
  // A turn can only start the timer when the app sees the turns.
  const start = cubeKnown(useApp.getState()) ? startWay : 'hold';
  const { state, effect } = step(timer, event, { inspection, start, stop: stopWay });
  const now = performance.now();
  useTimer.setState({ timer: state, now });
  const due = beeps ? beepsDue(state, before, now) : 0;
  if (due > 0) void beep(due);
  if (effect) void onEffect(effect, cube, event.type === 'turn');
  keepAnimating();
}

/** While the timer is moving, send a tick every frame so the digits redraw. */
function keepAnimating(): void {
  const moving = ['holding', 'inspecting', 'ready', 'tapped', 'running'].includes(
    useTimer.getState().timer.type,
  );
  if (!moving || frame !== undefined) return;
  const loop = () => {
    frame = undefined;
    send({ type: 'tick', now: performance.now() });
  };
  frame = requestAnimationFrame(loop);
}

async function onEffect(
  effect: NonNullable<TimerEffect>,
  cube: CubeState | null,
  byTurn: boolean,
): Promise<void> {
  switch (effect.type) {
    case 'solveStarted':
      started = {
        scramble: useTimer.getState().scramble ?? '',
        date: Date.now(),
        inspection: useTimer.getState().inspection,
      };
      showLive(
        recorder.start(effect.startedAt, useApp.getState().status === 'connected', cube, byTurn),
      );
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
      showLive(null);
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
