import type { Penalty, StartWay, StopWay } from '../core/timer';
import { deleteSolve, importSolves, listSolves, setPenalty } from '../data/db';
import { exportFileName, exportText } from '../data/export';
import { parseImport } from '../data/import';
import {
  beepsSetting,
  colorScrambleSetting,
  hideTimeSetting,
  inspectionSetting,
  scramblePictureSetting,
  startSetting,
  stopSetting,
} from '../data/settings';
import { beep } from './beep';
import { goToPage } from './page';
import { importText } from './solveText';
import { useTimer, type OpenRow } from './timerStore';

/**
 * What you do with the saved solves: load, change, delete, export and import them, and go back to
 * History. Also saves the settings the timer page uses. Writes timerStore.ts.
 */

export async function reloadSolves(): Promise<void> {
  try {
    useTimer.setState({ solves: await listSolves() });
  } catch (err) {
    console.error('Loading the solves failed', err);
  }
  useTimer.setState({ solvesLoaded: true });
}

export async function changePenalty(id: number, penalty: Penalty): Promise<void> {
  await setPenalty(id, penalty);
  await reloadSolves();
}

/** Its page then goes back to History by itself, to the same place. */
export async function removeSolve(id: number): Promise<void> {
  await deleteSolve(id);
  useTimer.setState({ returnToPlace: true });
  if (useTimer.getState().openRow === id) setOpenRow(null);
  await reloadSolves();
}

/** From a solve's page to History, at the place where you had scrolled to. */
export function backToHistory(): void {
  useTimer.setState({ returnToPlace: true });
  goToPage('history');
}

/** Open the details of a row of the History page, and close the ones that were open. */
export function setOpenRow(openRow: OpenRow | null): void {
  useTimer.setState({ openRow });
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

export function setInspection(on: boolean): void {
  inspectionSetting.save(on);
  useTimer.setState({ inspection: on });
}

export function setStartWay(startWay: StartWay): void {
  startSetting.save(startWay);
  useTimer.setState({ startWay });
}

export function setStopWay(stopWay: StopWay): void {
  stopSetting.save(stopWay);
  useTimer.setState({ stopWay });
}

export function setHideTime(on: boolean): void {
  hideTimeSetting.save(on);
  useTimer.setState({ hideTime: on });
}

/** Turning the beeps on plays one, so you know how loud it is. */
export function setBeeps(on: boolean): void {
  beepsSetting.save(on);
  useTimer.setState({ beeps: on });
  if (on) void beep(1);
}

/** Color the scramble as you go, and remember the choice. */
export function setColorScramble(on: boolean): void {
  colorScrambleSetting.save(on);
  useTimer.setState({ colorScramble: on });
}

/** Show the cube after the scramble on the timer page, and remember the choice. */
export function setScramblePicture(on: boolean): void {
  scramblePictureSetting.save(on);
  useTimer.setState({ scramblePicture: on });
}

export function reason(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/\.$/, '');
}
