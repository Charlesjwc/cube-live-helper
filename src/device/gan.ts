import { filter, map } from 'rxjs';
import { connectGanCube, type GanCubeEvent } from 'gan-web-bluetooth';
import { parseFaceTurn } from '../core/cube';
import type { ConnectOptions, CubeConnection, CubeEvent } from './types';

/** Adapter for gan-web-bluetooth (the original GAN-only library). */
export async function connectWithGan(opts: ConnectOptions): Promise<CubeConnection> {
  opts.onStatus?.('Select your cube…');
  const conn = await connectGanCube((_device, isFallbackCall) =>
    opts.askForMac(isFallbackCall === true),
  );
  return {
    library: 'gan',
    deviceName: conn.deviceName,
    mac: conn.deviceMAC,
    events$: conn.events$.pipe(
      map(translate),
      filter((e): e is CubeEvent => e !== null),
    ),
    requestFacelets: () => conn.sendCubeCommand({ type: 'REQUEST_FACELETS' }),
    requestBattery: () => conn.sendCubeCommand({ type: 'REQUEST_BATTERY' }),
    markSolved: () => conn.sendCubeCommand({ type: 'REQUEST_RESET' }),
    disconnect: () => conn.disconnect(),
  };
}

export function translate(e: GanCubeEvent): CubeEvent | null {
  switch (e.type) {
    case 'MOVE': {
      const turn = parseFaceTurn(e.move);
      if (!turn) return null;
      return {
        type: 'move',
        turn,
        serial: e.serial,
        hostTime: e.localTimestamp,
        cubeTime: e.cubeTimestamp,
      };
    }
    case 'FACELETS':
      return e.facelets.length === 54 ? { type: 'facelets', facelets: e.facelets } : null;
    case 'BATTERY':
      return { type: 'battery', level: e.batteryLevel };
    case 'DISCONNECT':
      return { type: 'disconnect' };
    default:
      return null;
  }
}
