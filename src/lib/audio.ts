/** Sound for the browser: a simple voice for keys and sample singers, and the microphone. */
import { detectMidi } from './pitch';
import { FRAME_MS, type Performance } from './performance';
import { midiToHz } from './song';

let shared: AudioContext | null = null;

export function audioContext(): AudioContext | null {
  try {
    shared ??= new AudioContext();
    if (shared.state === 'suspended') void shared.resume();
    return shared;
  } catch {
    return null; // no audio (some test browsers): everything still works silently
  }
}

/** A held tone for the on-screen piano / keyboard. Returns a function that stops it. */
export function playTone(midi: number, volume = 0.15): () => void {
  const ctx = audioContext();
  if (!ctx) return () => {};
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = midiToHz(midi);
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.02);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  return () => {
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
    osc.stop(ctx.currentTime + 0.06);
  };
}

/** Plays a whole performance (a sample singer's voice). Returns a function that stops it. */
export function playPerformance(p: Performance): () => void {
  const ctx = audioContext();
  if (!ctx) return () => {};
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  const start = ctx.currentTime + 0.05;
  gain.gain.setValueAtTime(0, start);
  for (const f of p) {
    const at = start + f.t / 1000;
    if (f.midi !== null) osc.frequency.setValueAtTime(midiToHz(f.midi), at);
    gain.gain.setTargetAtTime(f.midi === null ? 0 : f.volume * 0.12, at, FRAME_MS / 4000);
  }
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  const end = start + (p.at(-1)?.t ?? 0) / 1000 + 0.2;
  osc.stop(end);
  return () => {
    try {
      osc.stop();
    } catch {
      /* already stopped */
    }
  };
}

export interface Microphone {
  read: () => { midi: number | null; volume: number };
  close: () => void;
}

/** Asks for the microphone and returns a pitch reader. Throws a plain-language error if it can't. */
export async function openMicrophone(): Promise<Microphone> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can’t use a microphone.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch {
    throw new Error('The microphone is blocked. Allow it in the address bar, or sing with your keyboard instead.');
  }
  const ctx = audioContext();
  if (!ctx) throw new Error('This browser can’t process audio.');
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  return {
    read: () => {
      analyser.getFloatTimeDomainData(buffer);
      return detectMidi(buffer, ctx.sampleRate);
    },
    close: () => {
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
