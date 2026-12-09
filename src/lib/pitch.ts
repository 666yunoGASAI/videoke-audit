/**
 * Pitch detection for the microphone: the YIN algorithm (de Cheveigné & Kawahara, 2002),
 * trimmed to what a singing voice needs (about 70–1000 Hz).
 */
import { hzToMidi } from './song';

export const MIN_HZ = 70;
export const MAX_HZ = 1000;
/** Quieter than this (RMS) is treated as silence. */
export const SILENCE_RMS = 0.01;
const THRESHOLD = 0.15;

export function rms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

/** Loudness 0–1 for the scorers: a normal singing level lands around 0.5. */
export function loudness(r: number): number {
  return Math.min(1, r * 5);
}

/** Returns the pitch in Hz, or null if there's no clear pitch (silence, noise, a breath). */
export function detectHz(buffer: Float32Array, sampleRate: number): number | null {
  if (rms(buffer) < SILENCE_RMS) return null;
  const minLag = Math.floor(sampleRate / MAX_HZ);
  const maxLag = Math.min(Math.floor(sampleRate / MIN_HZ), Math.floor(buffer.length / 2));
  const window = buffer.length - maxLag;

  // Step 1–2: difference function, then cumulative-mean normalisation.
  const d = new Float32Array(maxLag + 1);
  let running = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const delta = buffer[i] - buffer[i + lag];
      sum += delta * delta;
    }
    running += sum;
    d[lag] = running === 0 ? 1 : (sum * lag) / running;
  }

  // Step 3: the first dip under the threshold, followed to its lowest point.
  let lag = -1;
  for (let l = minLag; l <= maxLag; l++) {
    if (d[l] < THRESHOLD) {
      while (l + 1 <= maxLag && d[l + 1] < d[l]) l++;
      lag = l;
      break;
    }
  }
  if (lag === -1) return null;

  // Step 4: parabolic interpolation for a pitch between whole samples.
  const a = d[lag - 1];
  const b = d[lag];
  const c = lag + 1 <= maxLag ? d[lag + 1] : b;
  const shift = a + c - 2 * b === 0 ? 0 : (a - c) / (2 * (a + c - 2 * b));
  return sampleRate / (lag + shift);
}

export function detectMidi(buffer: Float32Array, sampleRate: number): { midi: number | null; volume: number } {
  const hz = detectHz(buffer, sampleRate);
  return { midi: hz === null ? null : hzToMidi(hz), volume: hz === null ? 0 : loudness(rms(buffer)) };
}
