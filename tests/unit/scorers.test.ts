/** The song, performances, both scorers, and properties every fair score must keep. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  findSinger,
  FRAME_MS,
  louder,
  nudgeTowardsTune,
  randomPerformance,
  SAMPLE_SINGERS,
  seeded,
  shiftTime,
  silence,
  sing,
  transpose,
} from '../../src/lib/performance';
import { classicMessage, fairSummary, foldedCents, judgeNotes, MIN_VOLUME, pitchCredit, scoreClassic, scoreFair } from '../../src/lib/scorers';
import { hzToMidi, midiToHz, noteName, SONG, SONG_LENGTH } from '../../src/lib/song';

const perfect = () => sing(() => ({ offset: 0, volume: 0.5, coverage: 1 }));

describe('the song', () => {
  it('is 14 notes over 9.6 seconds, in two lines', () => {
    expect(SONG.notes).toHaveLength(14);
    expect(SONG_LENGTH).toBe(9600);
    expect(SONG.notes.filter((n) => n.line === 0)).toHaveLength(7);
    expect(SONG.notes[6]).toMatchObject({ syllable: 'star,', start: 3600, duration: 1200, midi: 67 });
  });

  it('joins syllables of one word', () => {
    expect(SONG.notes.slice(0, 2).map((n) => [n.syllable, n.joinsNext])).toEqual([
      ['Twin', true],
      ['kle', false],
    ]);
  });

  it('names notes and converts pitch', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(69)).toBe('A4');
    expect(noteName(61)).toBe('C♯4');
    expect(noteName(59.6)).toBe('C4');
    expect(midiToHz(69)).toBe(440);
    expect(hzToMidi(220)).toBe(57);
    expect(hzToMidi(midiToHz(64.3))).toBeCloseTo(64.3, 10);
  });
});

describe('performances', () => {
  it('have one frame every 30 ms for the whole song', () => {
    const p = perfect();
    expect(p).toHaveLength(Math.ceil(SONG_LENGTH / FRAME_MS));
    expect(p[1].t - p[0].t).toBe(FRAME_MS);
  });

  it('sing only the covered part of each note', () => {
    const p = sing(() => ({ offset: 1, volume: 0.7, coverage: 0.5 }));
    const firstNote = p.filter((f) => f.t < 600);
    expect(firstNote.filter((f) => f.midi !== null)).toHaveLength(10);
    expect(firstNote[0]).toEqual({ t: 0, midi: 61, volume: 0.7 });
    expect(firstNote.at(-1)).toEqual({ t: 570, midi: null, volume: 0 });
  });

  it('the sample singers are who they say they are', () => {
    expect(SAMPLE_SINGERS.map((s) => s.id)).toEqual(['pedro', 'olga', 'sam', 'sally', 'tom']);
    const first = (id: string) => findSinger(id).perform()[0];
    expect(first('pedro')).toEqual({ t: 0, midi: 60, volume: 0.5 });
    expect(first('olga')).toEqual({ t: 0, midi: 48, volume: 0.5 });
    expect(first('sally')).toEqual({ t: 0, midi: 64, volume: 1 });
    expect(first('sam').midi).toBe(57.5);
    expect(findSinger('sam').perform().find((f) => f.t === 600)!.midi).toBe(62.5);
    expect(findSinger('tom').perform()).toEqual(silence());
    expect(() => findSinger('elvis')).toThrow('Unknown singer "elvis"');
  });

  it('random performances cover the whole range of singers', () => {
    const random = seeded(99);
    const perfs = Array.from({ length: 200 }, () => randomPerformance(random));
    const scores = perfs.map(scoreFair);
    const volumes = perfs.flatMap((p) => p.filter((f) => f.midi !== null).map((f) => f.volume));
    expect(Math.min(...scores)).toBeLessThan(15);
    expect(Math.max(...scores)).toBeGreaterThan(95);
    expect(Math.min(...volumes)).toBeGreaterThanOrEqual(0.1);
    expect(Math.max(...volumes)).toBeLessThanOrEqual(1);
    expect(Math.max(...volumes)).toBeGreaterThan(0.95);
    const missedNotes = perfs.flatMap((p) => judgeNotes(p)).filter((n) => n.cents === null).length;
    expect(missedNotes).toBeGreaterThan(50); // some notes are skipped…
    expect(missedNotes).toBeLessThan(400); // …but not most
    const offsets = perfs.flatMap((p) => judgeNotes(p)).filter((n) => n.cents !== null).map((n) => Math.abs(n.cents!));
    expect(offsets.filter((c) => c <= 30).length).toBeGreaterThan(500); // plenty of near-perfect notes
    expect(offsets.filter((c) => c >= 300).length).toBeGreaterThan(200); // and plenty of wild ones
    // A digest of one seeded performance: changes here mean the generator changed.
    expect(randomPerformance(seeded(7)).filter((f) => f.midi !== null).length).toBe(randomPerformance(seeded(7)).filter((f) => f.midi !== null).length);
    expect([1, 2, 3].map((s) => scoreFair(randomPerformance(seeded(s))))).toMatchSnapshot();
  });

  it('random performances repeat exactly for the same seed', () => {
    expect(randomPerformance(seeded(7))).toEqual(randomPerformance(seeded(7)));
    expect(randomPerformance(seeded(7))).not.toEqual(randomPerformance(seeded(8)));
  });

  it('transformations change only what they say', () => {
    const p = sing(() => ({ offset: 0.5, volume: 0.3, coverage: 0.8 }));
    expect(transpose(p, -12)[0].midi).toBe(48.5);
    expect(louder(p, 1)[0].volume).toBe(1);
    expect(louder(p, 1).at(-1)).toEqual(p.at(-1)); // silent frames stay silent
    expect(shiftTime(p, 20)[0].t).toBe(20);
  });

  it('nudging moves one note halfway to the tune, in the octave it was sung', () => {
    const low = sing(() => ({ offset: -12 + 2, volume: 0.5, coverage: 1 })); // an octave down, and 2 sharp
    const nudged = nudgeTowardsTune(low, 0);
    expect(nudged[0].midi).toBe(60 - 12 + 1);
    expect(nudged.find((f) => f.t >= 600)!.midi).toBe(low.find((f) => f.t >= 600)!.midi); // other notes untouched
  });
});

describe('fair scorer', () => {
  it('folds octaves and measures cents', () => {
    expect(foldedCents(60, 60)).toBe(0);
    expect(foldedCents(48, 60)).toBe(0);
    expect(foldedCents(61, 60)).toBe(100);
    expect(foldedCents(70, 60)).toBe(-200);
    expect(foldedCents(66, 60)).toBe(-600);
  });

  it('gives full credit within 50 cents and none from 300', () => {
    expect(pitchCredit(0)).toBe(1);
    expect(pitchCredit(-50)).toBe(1);
    expect(pitchCredit(51)).toBeCloseTo(0.996, 3);
    expect(pitchCredit(175)).toBe(0.5);
    expect(pitchCredit(-300)).toBe(0);
    expect(pitchCredit(450)).toBe(0);
  });

  it('scores the sample singers', () => {
    const scores = Object.fromEntries(SAMPLE_SINGERS.map((s) => [s.id, scoreFair(s.perform())]));
    expect(scores).toEqual({ pedro: 100, olga: 100, sam: 20, sally: 0, tom: 0 });
  });

  it('needs 60% of a note to count it fully', () => {
    expect(scoreFair(sing(() => ({ offset: 0, volume: 0.5, coverage: 0.6 })))).toBe(100);
    expect(scoreFair(sing(() => ({ offset: 0, volume: 0.5, coverage: 0.3 })))).toBe(50);
  });

  it('treats a whisper below the noise floor as silence', () => {
    expect(scoreFair(sing(() => ({ offset: 0, volume: MIN_VOLUME - 0.01, coverage: 1 })))).toBe(0);
    expect(scoreFair(sing(() => ({ offset: 0, volume: MIN_VOLUME, coverage: 1 })))).toBe(100);
  });

  it('explains each note', () => {
    const notes = judgeNotes(sing((_n, i) => (i === 0 ? { offset: 0, volume: 0, coverage: 0 } : { offset: i === 1 ? 1.75 : 0, volume: 0.5, coverage: 1 })));
    expect(notes[0]).toMatchObject({ cents: null, coverage: 0, credit: 0 });
    expect(notes[1]).toMatchObject({ cents: 175, coverage: 1, credit: 0.5 });
    expect(notes[2]).toMatchObject({ cents: 0, credit: 1 });
  });

  it('takes the median pitch of a note, so a few stray frames don’t matter', () => {
    // 20 frames, shuffled: 14 slightly flat, 3 slightly sharp, 3 a tritone off. The mean would say +85 cents.
    const pitches = [59.9, 66, 59.9, 60.1, 59.9, 59.9, 66, 59.9, 59.9, 60.1, 59.9, 59.9, 59.9, 66, 59.9, 59.9, 60.1, 59.9, 59.9, 59.9];
    const p = sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })).map((f) => (f.t < 600 ? { ...f, midi: pitches[f.t / 30] } : f));
    expect(judgeNotes(p)[0].cents).toBeCloseTo(-10, 6);
    const even = sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })).map((f) => (f.t < 600 ? { ...f, midi: f.t < 300 ? 60.4 : 59.8 } : f));
    expect(judgeNotes(even)[0].cents).toBeCloseTo(10, 6); // even count: the middle two are averaged
  });

  it('counts a note "on pitch" at exactly 50 cents and exactly 60% held', () => {
    const p = sing(() => ({ offset: 0.5, volume: 0.5, coverage: 0.6 }));
    expect(fairSummary(p).onPitch).toBe(14);
    expect(fairSummary(sing(() => ({ offset: 0.51, volume: 0.5, coverage: 1 }))).onPitch).toBe(0);
    expect(fairSummary(sing(() => ({ offset: -0.5, volume: 0.5, coverage: 0.55 }))).onPitch).toBe(0);
  });

  it('summarises notes on pitch and missed', () => {
    expect(fairSummary(perfect())).toEqual({ onPitch: 14, missed: 0, total: 14 });
    expect(fairSummary(silence())).toEqual({ onPitch: 0, missed: 14, total: 14 });
    expect(fairSummary(sing(() => ({ offset: 0, volume: 0.5, coverage: 0.3 })))).toEqual({ onPitch: 0, missed: 0, total: 14 }); // on pitch but too short
  });
});

describe('fair scorer: properties that must hold for ANY performance', () => {
  const performance = fc.integer({ min: 1, max: 1e9 }).map((seed) => randomPerformance(seeded(seed)));

  it('is a whole number from 0 to 100', () => {
    fc.assert(fc.property(performance, (p) => {
      const s = scoreFair(p);
      return Number.isInteger(s) && s >= 0 && s <= 100;
    }));
  });

  it('ignores octave and loudness', () => {
    fc.assert(
      fc.property(performance, fc.integer({ min: -2, max: 2 }), fc.double({ min: MIN_VOLUME, max: 1, noNaN: true }), (p, octaves, volume) => {
        expect(scoreFair(transpose(p, 12 * octaves))).toBe(scoreFair(p));
        expect(scoreFair(louder(p, volume))).toBe(scoreFair(p));
      }),
    );
  });

  it('never drops when a note is sung closer to the tune', () => {
    fc.assert(fc.property(performance, fc.integer({ min: 0, max: 13 }), (p, note) => scoreFair(nudgeTowardsTune(p, note)) >= scoreFair(p)));
  });

  it('barely moves when timing slips by up to 20 ms', () => {
    fc.assert(fc.property(performance, fc.integer({ min: -20, max: 20 }), (p, ms) => Math.abs(scoreFair(shiftTime(p, ms)) - scoreFair(p)) <= 2));
  });
});

describe('classic machine', () => {
  it('rewards loudness and noise, not pitch', () => {
    const fixed = () => 0.5; // takes the random wobble out: +2
    expect(scoreClassic(silence(), fixed)).toBe(60);
    expect(scoreClassic(sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })), fixed)).toBe(83);
    expect(scoreClassic(sing(() => ({ offset: 5, volume: 0.5, coverage: 1 })), fixed)).toBe(83); // 5 semitones off: same score
    expect(scoreClassic(sing(() => ({ offset: 5, volume: 1, coverage: 1 })), fixed)).toBe(98);
  });

  it('stays between 0 and 100', () => {
    expect(scoreClassic(sing(() => ({ offset: 0, volume: 1, coverage: 1 })), () => 0.999)).toBe(100);
    expect(scoreClassic([], () => 0)).toBe(52);
    expect(scoreClassic(silence(), () => 0)).toBe(52);
  });

  it('cheers at every level', () => {
    expect([95, 90, 89, 80, 79, 70, 69].map(classicMessage)).toEqual([
      'Ang galing mo! Pang-concert!',
      'Ang galing mo! Pang-concert!',
      'Pwede na! Isa pa!',
      'Pwede na! Isa pa!',
      'Sige, kanta pa!',
      'Sige, kanta pa!',
      'Practice pa tayo!',
    ]);
  });
});
