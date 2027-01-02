/**
 * The short beeps of the inspection. They are made with the Web Audio API, the part of the browser
 * that makes sounds from code: an oscillator makes the tone, and a gain sets how loud it is.
 */

const PITCH_HZ = 880;
/** How long a beep lasts, and the pause between two. */
const BEEP_S = 0.15;
const VOLUME = 0.3;
/** The volume goes up and down over this time: a tone that starts at once also clicks. */
const FADE_S = 0.01;

/** The browser's sound output, made at the first beep. */
let audio: AudioContext | null = null;

/** Play this many beeps. Without sound nothing happens: the band shows the same warning. */
export async function beep(times: number): Promise<void> {
  try {
    audio ??= new AudioContext();
    // The browser may have put it to sleep.
    if (audio.state !== 'running') await audio.resume();
    for (let i = 0; i < times; i++) playOne(audio, audio.currentTime + i * 2 * BEEP_S);
  } catch (err) {
    console.warn('No beep', err);
  }
}

function playOne(audio: AudioContext, start: number): void {
  const end = start + BEEP_S;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = PITCH_HZ;
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(VOLUME, start + FADE_S);
  volume.gain.setValueAtTime(VOLUME, end - FADE_S);
  volume.gain.linearRampToValueAtTime(0, end);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(end);
}
