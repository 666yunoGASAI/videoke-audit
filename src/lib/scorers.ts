/**
 * Two ways to score the same performance.
 *
 * The CLASSIC MACHINE scores the way videoke scores often feel: a generous base, a big
 * bonus for being loud, a little for making any sound at all, and a random wobble.
 * It never looks at pitch. (It's a caricature, written to be caught by the audit.)
 *
 * The FAIR SCORER listens to each note: was it sung, and how close was the pitch?
 * An octave up or down counts as right, because not every voice can sing in the same range.
 */
import { FRAME_MS, type Performance } from './performance';
import { SONG, type SongNote } from './song';

export type Scorer = (p: Performance) => number;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Below this, a frame counts as silence (breath, room noise). */
export const MIN_VOLUME = 0.05;
const voiced = (f: { midi: number | null; volume: number }) => f.midi !== null && f.volume >= MIN_VOLUME;

// ---------------------------------------------------------------------------
// The classic machine
// ---------------------------------------------------------------------------

export function scoreClassic(p: Performance, random: () => number = Math.random): number {
  const sung = p.filter(voiced);
  const loudness = sung.length ? sung.reduce((s, f) => s + f.volume, 0) / sung.length : 0;
  const presence = p.length ? sung.length / p.length : 0;
  return Math.round(clamp(58 + 30 * loudness + 8 * presence + (random() * 16 - 6), 0, 100));
}

export function classicMessage(score: number): string {
  if (score >= 90) return 'Ang galing mo! Pang-concert!';
  if (score >= 80) return 'Pwede na! Isa pa!';
  if (score >= 70) return 'Sige, kanta pa!';
  return 'Practice pa tayo!';
}

// ---------------------------------------------------------------------------
// The fair scorer
// ---------------------------------------------------------------------------

/** Within 50 cents (half a semitone) is on pitch; 300 cents (3 semitones) off earns nothing. */
export const ON_PITCH_CENTS = 50;
export const NO_CREDIT_CENTS = 300;
/** Singing 60% of a note's length counts as singing all of it. */
export const FULL_COVERAGE = 0.6;

/** Distance in cents from the target, ignoring which octave was sung. Always between −600 and +600. */
export function foldedCents(sung: number, target: number): number {
  const cents = (sung - target) * 100;
  return cents - 1200 * Math.round(cents / 1200);
}

export function pitchCredit(cents: number): number {
  const off = Math.abs(cents);
  if (off <= ON_PITCH_CENTS) return 1;
  if (off >= NO_CREDIT_CENTS) return 0;
  return (NO_CREDIT_CENTS - off) / (NO_CREDIT_CENTS - ON_PITCH_CENTS);
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface NoteResult {
  note: SongNote;
  /** Cents from the target, octave-folded; null if the note wasn't sung. */
  cents: number | null;
  coverage: number;
  credit: number;
}

export function judgeNotes(p: Performance): NoteResult[] {
  return SONG.notes.map((note) => {
    const inNote = p.filter((f) => f.t >= note.start && f.t < note.start + note.duration && voiced(f));
    const expected = Math.round(note.duration / FRAME_MS);
    const coverage = Math.min(1, inNote.length / expected);
    if (inNote.length === 0) return { note, cents: null, coverage: 0, credit: 0 };
    const cents = foldedCents(median(inNote.map((f) => f.midi!)), note.midi);
    const credit = pitchCredit(cents) * Math.min(1, coverage / FULL_COVERAGE);
    return { note, cents, coverage, credit };
  });
}

export function scoreFair(p: Performance): number {
  const notes = judgeNotes(p);
  return Math.round((100 * notes.reduce((s, n) => s + n.credit, 0)) / notes.length);
}

/** "12 of 14 notes on pitch" style summary for the result screen. */
export function fairSummary(p: Performance): { onPitch: number; missed: number; total: number } {
  const notes = judgeNotes(p);
  return {
    onPitch: notes.filter((n) => n.cents !== null && Math.abs(n.cents) <= ON_PITCH_CENTS && n.coverage >= FULL_COVERAGE).length,
    missed: notes.filter((n) => n.cents === null).length,
    total: notes.length,
  };
}
