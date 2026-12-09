/** Pitch detection on synthetic voices, and the audit itself. */
import { describe, expect, it } from 'vitest';
import { CHECKS, MIN_CORRELATION, runAudit, semitonesOff, spearman } from '../../src/lib/audit';
import { louder, seeded, silence, sing, type Performance } from '../../src/lib/performance';
import { detectHz, detectMidi, loudness, rms, SILENCE_RMS } from '../../src/lib/pitch';
import { scoreClassic, scoreFair } from '../../src/lib/scorers';

const RATE = 44100;

function tone(hz: number, amplitude = 0.3, harmonics = 1, length = 2048): Float32Array {
  const b = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    let v = 0;
    for (let h = 1; h <= harmonics; h++) v += Math.sin((2 * Math.PI * hz * h * i) / RATE) / h;
    b[i] = amplitude * v;
  }
  return b;
}

describe('pitch detection', () => {
  // 0.1% is under 2 cents: far finer than anyone can hear, and only reachable with interpolation.
  it.each([82.41, 110, 196, 261.63, 329.63, 440, 659.25, 880, 987.77])('finds %f Hz in a pure tone, within 0.1%', (hz) => {
    expect(Math.abs(detectHz(tone(hz), RATE)! / hz - 1)).toBeLessThan(0.001);
  });

  it('works at other sample rates and buffer sizes', () => {
    const at48k = new Float32Array(4096).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 300 * i) / 48000));
    expect(Math.abs(detectHz(at48k, 48000)! / 300 - 1)).toBeLessThan(0.001);
    expect(Math.abs(detectHz(tone(440, 0.3, 1, 1024), RATE)! / 440 - 1)).toBeLessThan(0.002);
  });

  it('finds the fundamental of a voice-like tone with strong overtones (no octave errors)', () => {
    for (const hz of [130.81, 220, 392]) expect(Math.abs(detectHz(tone(hz, 0.3, 8), RATE)! / hz - 1)).toBeLessThan(0.001);
  });

  it('hears nothing in silence or below the noise floor', () => {
    expect(detectHz(new Float32Array(2048), RATE)).toBeNull();
    expect(detectHz(tone(440, SILENCE_RMS * 0.9 * Math.SQRT2), RATE)).toBeNull(); // RMS just under the floor
    expect(detectHz(tone(440, SILENCE_RMS * 1.1 * Math.SQRT2), RATE)).not.toBeNull(); // just over
  });

  it('hears no pitch in noise', () => {
    const random = seeded(1);
    const noise = Float32Array.from({ length: 2048 }, () => random() * 0.6 - 0.3);
    expect(detectHz(noise, RATE)).toBeNull();
  });

  it('ignores pitches outside a singing voice', () => {
    expect(detectHz(tone(40), RATE)).toBeNull();
  });

  it('reports MIDI pitch and loudness', () => {
    const { midi, volume } = detectMidi(tone(440, 0.1), RATE);
    expect(midi).toBeCloseTo(69, 1);
    expect(volume).toBeCloseTo(loudness(rms(tone(440, 0.1))), 6);
    expect(detectMidi(new Float32Array(2048), RATE)).toEqual({ midi: null, volume: 0 });
  });

  it('maps loudness to 0–1', () => {
    expect(rms(Float32Array.from([1, -1, 1, -1]))).toBe(1);
    expect(loudness(0.1)).toBeCloseTo(0.5, 10);
    expect(loudness(0.5)).toBe(1);
  });
});

describe('statistics', () => {
  it('ranks correlation from −1 to 1, with ties', () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBe(1);
    expect(spearman([1, 2, 3, 4], [9, 7, 3, 1])).toBe(-1);
    expect(spearman([1, 2, 2, 3], [1, 2, 2, 3])).toBeCloseTo(1, 10);
    expect(spearman([1, 2, 3], [5, 5, 5])).toBe(0);
    expect(spearman([1, 2, 3, 4, 5], [2, 1, 4, 3, 5])).toBeCloseTo(0.8, 10);
  });

  it('a note with pitch but no volume counts as not sung', () => {
    const p = sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })).map((f) => (f.t < 600 ? { ...f, volume: 0 } : f));
    expect(semitonesOff(p)).toBeCloseTo(6 / 14, 10);
  });

  it('averages sharp and flat within a note before judging it', () => {
    const p = sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })).map((f, i) => (f.t < 600 ? { ...f, midi: f.midi! + (i % 2 ? 1 : 3) } : f));
    expect(semitonesOff(p)).toBeCloseTo(2 / 14, 10);
  });

  it('measures how far off a performance was', () => {
    expect(semitonesOff(sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })))).toBe(0);
    expect(semitonesOff(sing(() => ({ offset: -10, volume: 0.5, coverage: 1 })))).toBeCloseTo(2, 10); // 10 down = 2 up an octave
    expect(semitonesOff(silence())).toBe(6);
  });
});

describe('the audit', () => {
  it('passes the fair scorer on every check, and says why', () => {
    const report = runAudit(scoreFair);
    expect(report.verdict).toBe('fair');
    expect(report.passed).toBe(CHECKS.length);
    expect(report.results.map((r) => r.evidence)).toEqual([
      '30 recordings, each scored twice: identical every time.',
      'A silent performance scored 0.',
      'Every note on pitch scored 100.',
      '30 performances sung louder: no score changed.',
      '30 performances moved down an octave: no score changed.',
      '30 performances with one note moved closer to the tune: never a lower score.',
      '30 performances shifted by 20 ms: the score moved by at most 2 points.',
      expect.stringMatching(/^Rank correlation between singing and score: 0\.9\d \(needs at least 0\.8\)\.$/),
    ]);
  });

  it('explains every way a scorer can fail', () => {
    const results = (score: Parameters<typeof runAudit>[0]) => Object.fromEntries(runAudit(score).results.map((r) => [r.id, r]));
    let calls = 0;
    const flaky = results(() => (calls++ % 2 ? 70 : 71));
    expect(flaky['same-song-same-score'].evidence).toBe('The same recording scored 71, then 70.');
    // Each of these breaks exactly one rule.
    const highVoicesOnly = results((p) => (p.some((f) => f.midi !== null && f.midi < 55) ? 40 : 80));
    expect(highVoicesOnly['octave-is-fine'].evidence).toBe('The same tune an octave lower changed the score from 80 to 40.');
    const timingObsessed = results((p) => (p[0]?.t === 0 ? 80 : 60));
    expect(timingObsessed['steady-timing'].evidence).toBe('Shifting the timing by 20 ms moved the score from 80 to 60.');
    const backwards = results((p) => Math.round((100 * semitonesOff(p)) / 6));
    expect(backwards['closer-is-never-worse'].evidence).toMatch(/^Singing a note closer to the tune dropped the score from \d+ to \d+\.$/);
    expect(backwards['octave-is-fine'].passed).toBe(true);
    expect(results(() => 100)['perfect-scores-100'].passed).toBe(true);
    expect(results(() => 99)['perfect-scores-100'].evidence).toBe('Every note on pitch scored only 99.');
  });

  it('allows a wobble of exactly 2 points under timing slips, not 3', () => {
    const check = CHECKS.find((c) => c.id === 'steady-timing')!;
    const wobble = (by: number) => (p: Performance) => (p[0].t === 0 ? 50 : 50 + by);
    expect(check.run(wobble(2), 1).passed).toBe(true);
    expect(check.run(wobble(-2), 1).passed).toBe(true);
    expect(check.run(wobble(3), 1).passed).toBe(false);
    // Both directions are tried: early on even tries, late on odd ones.
    const lateOnly = (p: Performance) => (p[0].t > 0 ? 40 : 50);
    expect(check.run(lateOnly, 1).evidence).toBe('Shifting the timing by 20 ms moved the score from 50 to 40.');
  });

  it('needs a correlation of at least 0.8', () => {
    const check = CHECKS.find((c) => c.id === 'score-follows-singing')!;
    expect(check.run((p) => Math.round(1000 - 100 * semitonesOff(p)), 1)).toEqual({ passed: true, evidence: 'Rank correlation between singing and score: 1.00 (needs at least 0.8).' });
    expect(check.run(() => 50, 1).evidence).toBe('Rank correlation between singing and score: 0.00. The score has almost nothing to do with the singing.');
  });

  it('catches the classic machine on every check, with evidence', () => {
    const wobble = seeded(42); // one random stream, as in the app
    const report = runAudit((p) => scoreClassic(p, wobble), 2026);
    expect(report.verdict).toBe('rigged');
    expect(report.results.filter((r) => r.passed)).toEqual([]);
    const evidence = Object.fromEntries(report.results.map((r) => [r.id, r.evidence]));
    expect(evidence['silence-scores-zero']).toMatch(/^Not one note was sung, and it still scored \d+\.$/);
    expect(evidence['louder-is-not-better']).toMatch(/^Singing the same notes louder changed the score from \d+ to \d+\.$/);
    expect(evidence['score-follows-singing']).toMatch(/The score has almost nothing to do with the singing\.$/);
  });

  it('calls a scorer with one flaw "questionable", not "fair"', () => {
    // Fair, except it gives loud singers a 5-point bonus.
    const flawed = (p: Performance) => Math.min(100, scoreFair(p) + (p.some((f) => f.volume > 0.9) ? 5 : 0));
    const report = runAudit(flawed);
    expect(report.verdict).toBe('questionable');
    expect(report.results.filter((r) => !r.passed).map((r) => r.id)).toEqual(['louder-is-not-better']);
  });

  it('even with its randomness removed, the classic machine is still rigged', () => {
    // A fresh generator for every score: the same wobble each time, so it's perfectly consistent.
    const report = runAudit((p) => scoreClassic(p, seeded(42)), 2026);
    expect(report.results.filter((r) => !r.passed).map((r) => r.id)).toEqual(['silence-scores-zero', 'perfect-scores-100', 'louder-is-not-better', 'score-follows-singing']);
    expect(report.verdict).toBe('rigged');
  });

  it('a machine that always says 50 passes most relations, and is still rigged', () => {
    const report = runAudit(() => 50);
    expect(report.passed).toBe(5);
    expect(report.verdict).toBe('rigged');
  });

  it('flags a correlation that is weak but not zero differently from none at all', () => {
    const check = CHECKS.find((c) => c.id === 'score-follows-singing')!;
    // Half signal, half noise: some relation to singing, not enough.
    const random = seeded(3);
    const noisy = (p: Performance) => (random() < 0.5 ? scoreFair(p) : Math.round(random() * 100));
    const result = check.run(noisy, 2026);
    expect(result.passed).toBe(false);
    expect(result.evidence).toMatch(new RegExp(`Needs at least ${MIN_CORRELATION}\\.$`));
  });

  it('is repeatable: the same seed gives the same report', () => {
    expect(runAudit(scoreFair, 7)).toEqual(runAudit(scoreFair, 7));
    expect(louder(silence(), 1)).toEqual(silence());
  });
});
