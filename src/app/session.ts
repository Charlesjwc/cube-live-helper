import type { Subscription } from 'rxjs';
import {
  SOLVED,
  applyTurn,
  formatFaceTurn,
  fromFacelets,
  sameState,
  type CubeState,
  type FaceTurn,
} from '../core/cube';
import { connectCube } from '../device/connect';
import { loadMac, normalizeMac, saveMac } from '../device/mac';
import { rememberedDevice } from '../device/rememberDevice';
import type { CubeConnection, CubeEvent, LibraryId } from '../device/types';
import { EMPTY_STATS, useApp, type AppState, type Stats } from './store';

/**
 * The session runs one cube connection from start to end:
 * 1. Connect with the chosen library, then ask the cube for its stickers and battery.
 * 2. The first sticker report sets our tracked state. After that every turn updates it.
 * 3. When you stop turning for a moment, ask the cube for its stickers again and compare them
 *    with our state. A mismatch means we missed or misread a turn.
 * 4. If the connection drops (usually the cube going to sleep), keep trying to reconnect to the
 *    same cube without the picker, then compare states again.
 * It writes what the screen needs into the store, and tells the 3D cube about every change.
 */

const CHECK_AFTER_IDLE_MS = 1200;
const RECONNECT_EVERY_MS = 3000;
const RECONNECT_ATTEMPT_TIMEOUT_MS = 20000;
const RECONNECT_GIVE_UP_MS = 10 * 60 * 1000;
const MAX_MOVES_SHOWN = 300;

/** What the 3D cube needs to hear: start over from a state, or animate one turn. */
export type ViewEvent = { type: 'reset'; state: CubeState } | { type: 'turn'; turn: FaceTurn };

type ViewListener = (e: ViewEvent) => void;

/** Every turn, after it was applied. `state` is null before the starting state is known. */
export interface TurnEvent {
  turn: FaceTurn;
  hostTime: number | null;
  cubeTime: number | null;
  state: CubeState | null;
}
/**
 * What found that the cube differs from our state: a sticker check while connected, or the first
 * report after a reconnect (automatic, or because you pressed Connect again). Or you said so
 * yourself, with "My cube is solved" ('marked').
 */
export type ResyncCause = 'check' | 'reconnect' | 'marked';
type ResyncListener = (cause: ResyncCause) => void;
type TurnListener = (e: TurnEvent) => void;

class CubeSession {
  private conn: CubeConnection | null = null;
  private sub: Subscription | null = null;
  private viewListeners = new Set<ViewListener>();
  private turnListeners = new Set<TurnListener>();
  private resyncListeners = new Set<ResyncListener>();
  private userDisconnected = false;
  private lastSerial: number | undefined;
  private lastHostTime: number | null = null;
  private checkTimer: number | undefined;
  /** Set when we ask for stickers: the move count at that moment, so late replies are ignored. */
  private pendingCheck: number | null = null;
  /** True until the cube's first sticker report after a connect or reconnect. */
  private needInitialState = true;
  /** Whether that first report comes after an automatic reconnect (then we compare). */
  private afterReconnect = false;
  private reconnectStartedAt = 0;
  private reconnecting = false;

  onView(listener: ViewListener): () => void {
    this.viewListeners.add(listener);
    const cube = useApp.getState().cube;
    if (cube) listener({ type: 'reset', state: cube });
    return () => this.viewListeners.delete(listener);
  }

  /** Called for every turn after it is applied. Returns a function that stops listening. */
  onTurn(listener: TurnListener): () => void {
    this.turnListeners.add(listener);
    return () => this.turnListeners.delete(listener);
  }

  /**
   * Called when a sticker check, or the check after a reconnect (automatic or yours), differs from
   * our state and the cube's state is taken, and when you mark the cube as solved. Returns a
   * function that stops listening.
   */
  onResync(listener: ResyncListener): () => void {
    this.resyncListeners.add(listener);
    return () => this.resyncListeners.delete(listener);
  }

  setLibrary(library: LibraryId): void {
    useApp.setState({ library });
  }

  async connect(): Promise<void> {
    const { library } = useApp.getState();
    this.userDisconnected = false;
    this.reconnecting = false;
    this.afterReconnect = false;
    this.set({
      status: 'connecting',
      statusText: 'Opening the Bluetooth picker…',
      connectFailed: false,
    });
    const started = performance.now();
    try {
      const conn = await connectCube(library, this.connectOptions(true));
      this.updateStats({ lastConnectMs: Math.round(performance.now() - started) });
      this.attach(conn, 'Connected');
    } catch (err) {
      this.set({
        status: 'disconnected',
        statusText: `Could not connect: ${message(err)}`,
        connectFailed: true,
      });
      this.log(`Connect failed: ${message(err)}`);
    }
  }

  async disconnect(): Promise<void> {
    this.userDisconnected = true;
    this.reconnecting = false;
    const conn = this.conn;
    this.detach();
    await conn?.disconnect().catch(() => {});
    this.set({ status: 'disconnected', statusText: 'Disconnected', connectFailed: false });
    this.log('Disconnected by you');
  }

  /** Compare with the cube's stickers right now. */
  checkNow(): void {
    void this.requestCheck();
  }

  /** Tell the app and the cube that the cube is solved now. A running solve stops. */
  async markSolved(): Promise<void> {
    // The app first: a solve stops at the moment of the press, not when the cube has answered.
    this.needInitialState = false;
    this.pendingCheck = null;
    window.clearTimeout(this.checkTimer);
    this.setCube(SOLVED, true);
    this.log('Marked as solved');
    this.resyncListeners.forEach((l) => l('marked'));
    await this.conn?.markSolved().catch((err) => this.log(`Reset failed: ${message(err)}`));
  }

  /** Start a fresh count for a new reliability run, keeping the connection. */
  resetStats(): void {
    this.set({ moves: [], stats: EMPTY_STATS, log: [], lastCheck: null });
    this.lastSerial = undefined;
    this.lastHostTime = null;
  }

  // -------------------------------------------------------------------------------------------

  private connectOptions(mayAsk: boolean) {
    return {
      onStatus: (text: string) => this.set({ statusText: text }),
      askForMac: async (lastChance: boolean) => {
        const saved = normalizeMac(loadMac());
        if (saved) return saved;
        if (!lastChance || !mayAsk) return null;
        const typed = window.prompt(
          "The cube's MAC address couldn't be read automatically.\n" +
            'Type it here (six pairs like AB:12:CD:34:EF:56). The README says where to find it.',
        );
        const mac = typed ? normalizeMac(typed) : null;
        if (mac) saveMac(mac);
        return mac;
      },
    };
  }

  private attach(conn: CubeConnection, how: string): void {
    this.detach();
    this.conn = conn;
    this.needInitialState = true;
    this.lastSerial = undefined;
    if (conn.mac && normalizeMac(conn.mac)) saveMac(normalizeMac(conn.mac)!);
    this.set({
      status: 'connected',
      statusText: `${how} to ${conn.deviceName}`,
      deviceName: conn.deviceName,
      mac: conn.mac,
    });
    this.log(`${how} to ${conn.deviceName} (${conn.mac || 'no MAC needed'})`);
    this.sub = conn.events$.subscribe({
      next: (e) => this.handle(e),
      error: (err) => {
        this.log(`Connection error: ${message(err)}`);
        this.onDropped();
      },
    });
    void conn.requestBattery().catch(() => {});
    void this.requestCheck();
  }

  private detach(): void {
    this.sub?.unsubscribe();
    this.sub = null;
    this.conn = null;
    window.clearTimeout(this.checkTimer);
    this.pendingCheck = null;
  }

  private handle(e: CubeEvent): void {
    switch (e.type) {
      case 'move':
        return this.onMove(e);
      case 'facelets':
        return this.onFacelets(e.facelets);
      case 'battery':
        return this.set({ battery: e.level });
      case 'disconnect':
        return this.onDropped();
    }
  }

  private onMove(e: Extract<CubeEvent, { type: 'move' }>): void {
    const { stats, moves, cube } = useApp.getState();
    let gap = 0;
    if (e.serial !== undefined) {
      if (this.lastSerial !== undefined) gap = (e.serial - this.lastSerial - 1 + 256) % 256;
      this.lastSerial = e.serial;
    }
    const recovered = e.hostTime === null;
    const sincePrev =
      e.hostTime !== null && this.lastHostTime !== null
        ? Math.round(e.hostTime - this.lastHostTime)
        : null;
    if (e.hostTime !== null) this.lastHostTime = e.hostTime;
    if (gap > 0) this.log(`Move counter skipped ${gap} before turn ${stats.moves + 1}`);

    const record = {
      n: stats.moves + 1,
      text: formatFaceTurn(e.turn),
      recovered,
      gapBefore: gap,
      sincePrev,
    };
    this.set({
      moves: [record, ...moves].slice(0, MAX_MOVES_SHOWN),
      stats: {
        ...stats,
        moves: stats.moves + 1,
        recoveredMoves: stats.recoveredMoves + (recovered ? 1 : 0),
        counterGaps: stats.counterGaps + gap,
      },
    });
    const after = cube ? applyTurn(cube, e.turn) : null;
    if (after) {
      this.set({ cube: after });
      this.emit({ type: 'turn', turn: e.turn });
    }
    const turnEvent = { turn: e.turn, hostTime: e.hostTime, cubeTime: e.cubeTime, state: after };
    this.turnListeners.forEach((l) => l(turnEvent));
    // Any reply to an earlier sticker request is now out of date.
    this.pendingCheck = null;
    window.clearTimeout(this.checkTimer);
    this.checkTimer = window.setTimeout(() => void this.requestCheck(), CHECK_AFTER_IDLE_MS);
  }

  private onFacelets(facelets: string): void {
    const reported = fromFacelets(facelets);
    if (!reported) {
      this.log(`Cube sent stickers we couldn't read: ${facelets}`);
      return;
    }
    const { cube, stats } = useApp.getState();
    if (this.needInitialState || !cube) {
      this.needInitialState = false;
      this.pendingCheck = null;
      if (!this.afterReconnect || !cube) {
        this.log('Read the starting state from the cube.');
        // Turned while you had it disconnected: turns are missing, as after a failed check.
        const differs = cube !== null && !sameState(cube, reported);
        this.setCube(reported, true);
        if (differs) this.resyncListeners.forEach((l) => l('reconnect'));
        return;
      }
      if (!sameState(cube, reported)) {
        // Not counted as a failed check: the turn that woke the cube may have been made while
        // we were not connected, so a difference here isn't necessarily the library's fault.
        this.log('After reconnecting, the cube differs from what we tracked. Using the cube.');
        this.updateStats({ reconnectDiffered: stats.reconnectDiffered + 1 });
        this.setCube(reported, true);
        this.resyncListeners.forEach((l) => l('reconnect'));
      } else {
        this.log('After reconnecting, the cube matches what we tracked.');
        this.updateStats({ reconnectMatched: stats.reconnectMatched + 1 });
      }
      return;
    }
    if (this.pendingCheck === null || this.pendingCheck !== stats.moves) return;
    this.pendingCheck = null;
    const ok = sameState(cube, reported);
    this.set({ lastCheck: { ok, at: Date.now() } });
    if (ok) {
      this.updateStats({ checksPassed: stats.checksPassed + 1 });
    } else {
      this.updateStats({ checksFailed: stats.checksFailed + 1 });
      this.log(`Mismatch after turn ${stats.moves}: a turn was missed or misread. Using the cube.`);
      this.setCube(reported, true);
      this.resyncListeners.forEach((l) => l('check'));
    }
  }

  private async requestCheck(): Promise<void> {
    if (!this.conn) return;
    this.pendingCheck = useApp.getState().stats.moves;
    await this.conn.requestFacelets().catch((err) => {
      this.log(`Sticker request failed: ${message(err)}`);
    });
  }

  private onDropped(): void {
    if (!this.conn) return;
    this.detach();
    if (this.userDisconnected) return;
    const { stats } = useApp.getState();
    this.updateStats({ disconnects: stats.disconnects + 1 });
    this.log('Connection lost (the cube may have gone to sleep). Reconnecting…');
    void this.reconnectLoop();
  }

  private async reconnectLoop(): Promise<void> {
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.reconnectStartedAt = performance.now();
    const { library } = useApp.getState();
    let attempt = 0;
    while (this.reconnecting && !this.userDisconnected) {
      attempt++;
      this.set({
        status: 'reconnecting',
        statusText: `Reconnecting… (attempt ${attempt}). Turn the cube to wake it up.`,
      });
      try {
        const conn = await withTimeout(
          connectCube(library, this.connectOptions(false), true),
          RECONNECT_ATTEMPT_TIMEOUT_MS,
          // An attempt that finishes after we gave up on it is closed again.
          (late) => void late.disconnect().catch(() => {}),
        );
        if (!this.reconnecting || this.userDisconnected) {
          await conn.disconnect().catch(() => {});
          return;
        }
        this.reconnecting = false;
        const ms = Math.round(performance.now() - this.reconnectStartedAt);
        const { stats } = useApp.getState();
        this.updateStats({ autoReconnects: stats.autoReconnects + 1, lastReconnectMs: ms });
        this.afterReconnect = true;
        this.attach(conn, `Reconnected after ${(ms / 1000).toFixed(1)} s`);
        return;
      } catch (err) {
        // Stop a connection attempt that is still hanging before starting the next one.
        try {
          rememberedDevice()?.gatt?.disconnect();
        } catch {
          /* nothing to stop */
        }
        if (attempt === 1 || attempt % 10 === 0) {
          this.log(`Reconnect attempt ${attempt} failed: ${message(err)}`);
        }
      }
      if (performance.now() - this.reconnectStartedAt > RECONNECT_GIVE_UP_MS) break;
      await sleep(RECONNECT_EVERY_MS);
    }
    if (this.reconnecting) {
      this.reconnecting = false;
      this.set({
        status: 'disconnected',
        statusText: 'Gave up reconnecting after 10 minutes. Press Connect cube to try again.',
        connectFailed: true,
      });
      this.log('Gave up reconnecting');
    }
  }

  private setCube(state: CubeState, redraw: boolean): void {
    this.set({ cube: state });
    if (redraw) this.emit({ type: 'reset', state });
  }

  private emit(e: ViewEvent): void {
    this.viewListeners.forEach((l) => l(e));
  }

  private set(partial: Partial<AppState>): void {
    useApp.setState(partial);
  }

  private updateStats(partial: Partial<Stats>): void {
    useApp.setState((s) => ({ stats: { ...s.stats, ...partial } }));
  }

  private log(text: string): void {
    useApp.setState((s) => ({ log: [{ at: Date.now(), text }, ...s.log].slice(0, 200) }));
  }
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function withTimeout<T>(p: Promise<T>, ms: number, onLate: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let timedOut = false;
    const t = setTimeout(() => {
      timedOut = true;
      reject(new Error('timed out'));
    }, ms);
    p.then(
      (v) => {
        clearTimeout(t);
        if (timedOut) onLate(v);
        else resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export const session = new CubeSession();
