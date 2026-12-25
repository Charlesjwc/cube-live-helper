/**
 * The cube's MAC address (its Bluetooth hardware address, six pairs like AB:12:CD:34:EF:56).
 * GAN cubes scramble ("encrypt") their messages with a key made from it. Chrome hides it from web
 * pages, so the library tries to read it from the cube's advertisement; if that fails, you type
 * it once and we keep it in the browser's localStorage.
 */
const KEY = 'cube-live-helper:mac';

export function normalizeMac(text: string): string | null {
  const hex = text.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/../g)!.join(':');
}

export function loadMac(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveMac(mac: string): void {
  try {
    localStorage.setItem(KEY, mac);
  } catch {
    /* storage full or blocked: you'll just be asked again */
  }
}
