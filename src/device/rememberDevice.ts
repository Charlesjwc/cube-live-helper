/**
 * Reconnecting without the device picker.
 *
 * Both libraries start every connection with `navigator.bluetooth.requestDevice()`, the call
 * that opens Chrome's "pick a Bluetooth device" window. Chrome only allows that call right after
 * a click, so a library can't reconnect by itself when the cube wakes up from sleep.
 *
 * But once you have picked the cube, the page keeps a `BluetoothDevice` object for it and may
 * reconnect to that object at any time, no click needed. So we wrap `requestDevice`:
 * - On a normal connect we let the picker open and remember the device you picked.
 * - On a reconnect we hand the library the remembered device straight away, without a picker.
 */

let remembered: BluetoothDevice | null = null;
let reuseNext = false;
let installed = false;

function install(): void {
  if (installed || typeof navigator === 'undefined' || !navigator.bluetooth) return;
  installed = true;
  const original = navigator.bluetooth.requestDevice.bind(navigator.bluetooth);
  navigator.bluetooth.requestDevice = async (options?: RequestDeviceOptions) => {
    if (reuseNext && remembered) return remembered;
    // `options` is always given by the libraries; the cast satisfies the overloads.
    const device = await original(options as RequestDeviceOptions);
    remembered = device;
    return device;
  };
}

/** Runs a library's connect function, opening the picker as usual. */
export async function withPicker<T>(connect: () => Promise<T>): Promise<T> {
  install();
  reuseNext = false;
  return connect();
}

/** Runs a library's connect function on the cube picked last time, without a picker. */
export async function withRememberedDevice<T>(connect: () => Promise<T>): Promise<T> {
  install();
  if (!remembered) throw new Error('No cube picked yet');
  reuseNext = true;
  try {
    return await connect();
  } finally {
    reuseNext = false;
  }
}

export function rememberedDevice(): BluetoothDevice | null {
  return remembered;
}
