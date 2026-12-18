import { connectDemo } from './demo';
import { withPicker, withRememberedDevice } from './rememberDevice';
import { connectWithSmartcube } from './smartcube';
import type { ConnectOptions, CubeConnection, LibraryId } from './types';

/**
 * Connects with the chosen library. `reconnect` reuses the cube picked last time, so no picker
 * opens (see rememberDevice.ts).
 */
export function connectCube(
  library: LibraryId,
  opts: ConnectOptions,
  reconnect = false,
): Promise<CubeConnection> {
  if (library === 'demo') return connectDemo();
  const run = () => connectWithSmartcube(opts);
  return reconnect ? withRememberedDevice(run) : withPicker(run);
}

export function webBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}
