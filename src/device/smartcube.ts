import { filter, map } from 'rxjs';
import { connectSmartCube, type SmartCubeEvent } from 'smartcube-web-bluetooth';
import { parseFaceTurn } from '../core/cube';
import type { ConnectOptions, CubeConnection, CubeEvent } from './types';

/** Adapter for smartcube-web-bluetooth (the maintained fork that supports many cube brands). */
export async function connectWithSmartcube(opts: ConnectOptions): Promise<CubeConnection> {
  const conn = await connectSmartCube({
    macAddressProvider: (_device, isFallbackCall) => opts.askForMac(isFallbackCall === true),
    onStatus: opts.onStatus,
  });
  return {
    library: 'smartcube',
    deviceName: conn.deviceName,
    mac: conn.deviceMAC,
    events$: conn.events$.pipe(
      map(translate),
      filter((e): e is CubeEvent => e !== null),
    ),
    requestFacelets: () => conn.sendCommand({ type: 'REQUEST_FACELETS' }),
    requestBattery: () => conn.sendCommand({ type: 'REQUEST_BATTERY' }),
    markSolved: () => conn.sendCommand({ type: 'REQUEST_RESET' }),
    disconnect: () => conn.disconnect(),
  };
}

export function translate(e: SmartCubeEvent): CubeEvent | null {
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
