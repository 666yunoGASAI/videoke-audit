/**
 * The song: "Twinkle, Twinkle, Little Star" (melody from 1761, words from 1806; public domain).
 * Pitches are MIDI note numbers (60 = middle C); times are milliseconds from the first note.
 */
export interface SongNote {
  midi: number;
  start: number;
  duration: number;
  syllable: string;
  /** True when the next syllable belongs to the same word ("Twin" + "kle"). */
  joinsNext: boolean;
  line: number;
}

export const BEAT_MS = 600;

const LINES: [number, string, number][][] = [
  [
    [60, 'Twin-', 1], [60, 'kle', 1], [67, 'twin-', 1], [67, 'kle', 1], [69, 'lit-', 1], [69, 'tle', 1], [67, 'star,', 2],
  ],
  [
    [65, 'how', 1], [65, 'I', 1], [64, 'won-', 1], [64, 'der', 1], [62, 'what', 1], [62, 'you', 1], [60, 'are', 2],
  ],
];

function build(): SongNote[] {
  const notes: SongNote[] = [];
  let t = 0;
  LINES.forEach((line, lineIndex) =>
    line.forEach(([midi, syllable, beats]) => {
      const joinsNext = syllable.endsWith('-');
      notes.push({ midi, start: t, duration: beats * BEAT_MS, syllable: joinsNext ? syllable.slice(0, -1) : syllable, joinsNext, line: lineIndex });
      t += beats * BEAT_MS;
    }),
  );
  return notes;
}

export const SONG = { title: 'Twinkle, Twinkle, Little Star', number: '10761', notes: build() };
export const SONG_LENGTH = SONG.notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0);

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function noteName(midi: number): string {
  const n = Math.round(midi);
  return `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}
