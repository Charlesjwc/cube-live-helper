import { afterEach, describe, expect, it, vi } from 'vitest';

// A fake `navigator.bluetooth` whose requestDevice stands in for Chrome's device picker.
function fakeBluetooth() {
  const device = { name: 'GANicXXX' } as BluetoothDevice;
  const picker = vi.fn(async () => device);
  vi.stubGlobal('navigator', { bluetooth: { requestDevice: picker } });
  return { device, picker };
}

describe('reconnecting without the picker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('refuses to reconnect before a cube was picked', async () => {
    fakeBluetooth();
    const { withRememberedDevice } = await import('./rememberDevice');
    await expect(withRememberedDevice(async () => 'connected')).rejects.toThrow(
      'No cube picked yet',
    );
  });

  it('returns the remembered cube without opening the picker again', async () => {
    const { device, picker } = fakeBluetooth();
    const { withPicker, withRememberedDevice, rememberedDevice } = await import('./rememberDevice');

    // A normal connect: the library calls requestDevice, the picker opens.
    await withPicker(() => navigator.bluetooth.requestDevice({ acceptAllDevices: true }));
    expect(picker).toHaveBeenCalledTimes(1);
    expect(rememberedDevice()).toBe(device);

    // A reconnect: the library calls requestDevice again, but gets the remembered device.
    const got = await withRememberedDevice(() =>
      navigator.bluetooth.requestDevice({ acceptAllDevices: true }),
    );
    expect(got).toBe(device);
    expect(picker).toHaveBeenCalledTimes(1);
  });

  it('a late, abandoned attempt does not make the next attempt open the picker', async () => {
    const { device, picker } = fakeBluetooth();
    const { withPicker, withRememberedDevice } = await import('./rememberDevice');
    await withPicker(() => navigator.bluetooth.requestDevice({ acceptAllDevices: true }));

    // Attempt 1 hangs; we give up on it and start attempt 2, which is still connecting.
    let finishFirst!: () => void;
    const first = withRememberedDevice(() => new Promise<void>((r) => (finishFirst = r)));
    let continueSecond!: () => void;
    const second = withRememberedDevice(async () => {
      await new Promise<void>((r) => (continueSecond = r));
      return navigator.bluetooth.requestDevice({ acceptAllDevices: true });
    });

    // Attempt 1 ends late, in the middle of attempt 2.
    finishFirst();
    await first;
    continueSecond();
    expect(await second).toBe(device);
    expect(picker).toHaveBeenCalledTimes(1);
  });
});
