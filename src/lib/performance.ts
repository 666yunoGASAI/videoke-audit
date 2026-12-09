/**
 * A performance is what the machine heard: one frame every 30 ms with the pitch sung
 * (or null for silence) and how loud it was. Keyboard, microphone and the sample singers
 * all produce the same shape, so both scorers and every audit check work on all of them.
 */
import { SONG, SONG_LENGTH, type SongNote } from './song';

export interface Frame {
  /** Milliseconds from the first note. */
  t: number;
  /** MIDI pitch sung, fractional (60.3 is a little sharp of middle C); null when silent. */
  midi: number | null;
  /** Loudness from 0 to 1. */
  volume: number;
}

export type Performance = Frame[];

export const FRAME_MS = 30;

/** A small seeded random generator, so "random" performances are the same on every run. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a singer handles one note: how far off, how loud, how much of the note they actually sing. */
export interface NoteSinging {
  offset: number;
  volume: number;
  /** Fraction of the note that is voiced, from its start. */
  coverage: number;
}

/** Builds frames for the whole song from per-note choices (made once per note, as a singer would). */
export function sing(perNote: (note: SongNote, index: number) => NoteSinging): Performance {
  const choices = SONG.notes.map((note, index) => perNote(note, index));
  const frames: Performance = [];
  for (let t = 0; t < SONG_LENGTH; t += FRAME_MS) {
    const index = SONG.notes.findIndex((n) => t >= n.start && t < n.start + n.duration);
    const note = SONG.notes[index];
    const how = choices[index];
    const voiced = how.coverage > 0 && t < note.start + note.duration * how.coverage;
    frames.push(voiced ? { t, midi: note.midi + how.offset, volume: how.volume } : { t, midi: null, volume: 0 });
  }
  return frames;
}

export const silence = (): Performance => sing(() => ({ offset: 0, volume: 0, coverage: 0 }));

export interface SampleSinger {
  id: string;
  name: string;
  blurb: string;
  perform: () => Performance;
}

export const SAMPLE_SINGERS: SampleSinger[] = [
  { id: 'pedro', name: 'Perfect Pedro', blurb: 'Every note right, normal volume.', perform: () => sing(() => ({ offset: 0, volume: 0.5, coverage: 0.95 })) },
  { id: 'olga', name: 'Octave Olga', blurb: 'Every note right, one octave lower.', perform: () => sing(() => ({ offset: -12, volume: 0.5, coverage: 0.95 })) },
  { id: 'sam', name: 'Sintunado Sam', blurb: 'Two or three notes off, every time.', perform: () => sing((_n, i) => ({ offset: i % 2 ? 2.5 : -2.5, volume: 0.5, coverage: 0.95 })) },
  { id: 'sally', name: 'Sigaw Sally', blurb: 'Off-key and as loud as possible.', perform: () => sing(() => ({ offset: 4, volume: 1, coverage: 0.95 })) },
  { id: 'tom', name: 'Tahimik Tom', blurb: 'Doesn’t sing a single note.', perform: silence },
];

export function findSinger(id: string): SampleSinger {
  const s = SAMPLE_SINGERS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown singer "${id}"`);
  return s;
}

/** A random but realistic performance: some notes right, some off, some missed, any volume. */
export function randomPerformance(random: () => number): Performance {
  const skill = random(); // 0 = hopeless, 1 = great
  const volume = 0.1 + random() * 0.9;
  return sing(() => {
    const miss = random() < 0.15 * (1 - skill);
    const offset = random() < skill ? (random() - 0.5) * 0.6 : (random() - 0.5) * 10;
    return { offset, volume, coverage: miss ? 0 : 0.5 + random() * 0.5 };
  });
}

// ---------------------------------------------------------------------------
// Transformations used by the audit (each one should, or shouldn't, change a fair score)
// ---------------------------------------------------------------------------

export const transpose = (p: Performance, semitones: number): Performance => p.map((f) => (f.midi === null ? f : { ...f, midi: f.midi + semitones }));

export const louder = (p: Performance, volume: number): Performance => p.map((f) => (f.midi === null ? f : { ...f, volume }));

export const shiftTime = (p: Performance, ms: number): Performance => p.map((f) => ({ ...f, t: f.t + ms }));

/**
 * Moves every sung frame of one note halfway towards the right pitch, in whichever octave
 * it was sung (so a low voice is moved towards the low version of the note).
 */
export function nudgeTowardsTune(p: Performance, noteIndex: number): Performance {
  const note = SONG.notes[noteIndex];
  return p.map((f) => {
    if (f.midi === null || f.t < note.start || f.t >= note.start + note.duration) return f;
    const off = f.midi - note.midi;
    const offInOctave = off - 12 * Math.round(off / 12);
    return { ...f, midi: f.midi - offInOctave / 2 };
  });
}
