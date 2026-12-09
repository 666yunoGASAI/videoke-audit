/**
 * The audit. A videoke score has no "expected value" to compare against, so instead of
 * asserting exact scores, each check states a RELATION that any honest scorer must keep
 * (metamorphic testing), or a pattern it must show across hundreds of performances
 * (statistical testing). The same checks run against both scorers.
 */
import { louder, nudgeTowardsTune, randomPerformance, seeded, shiftTime, silence, sing, transpose, type Performance } from './performance';
import type { Scorer } from './scorers';
import { SONG } from './song';

export interface CheckResult {
  id: string;
  title: string;
  question: string;
  passed: boolean;
  /** Plain-language evidence: what was tried and what came back. */
  evidence: string;
}

export interface Check {
  id: string;
  title: string;
  question: string;
  run: (score: Scorer, seed: number) => { passed: boolean; evidence: string };
}

const TRIES = 30;

function many(seed: number, count = TRIES): Performance[] {
  const random = seeded(seed);
  return Array.from({ length: count }, () => randomPerformance(random));
}

/** Runs `pairs` (a performance and a transformed copy) and requires `ok(before, after)` for all. */
function relation(score: Scorer, perfs: Performance[], transform: (p: Performance, i: number) => Performance, ok: (a: number, b: number) => boolean, describe: (a: number, b: number) => string) {
  for (let i = 0; i < perfs.length; i++) {
    const a = score(perfs[i]);
    const b = score(transform(perfs[i], i));
    if (!ok(a, b)) return { passed: false, evidence: describe(a, b) };
  }
  return null;
}

/** Spearman rank correlation, from −1 to 1. */
export function spearman(xs: number[], ys: number[]): number {
  const rank = (v: number[]) => {
    const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(v.length);
    for (let i = 0; i < order.length; ) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
      for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const mx = mean(rx);
  const my = mean(ry);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return dx === 0 || dy === 0 ? 0 : num / Math.sqrt(dx * dy);
}

/** How well a performance was actually sung: average semitones off per note (a missed note counts as 6). */
export function semitonesOff(p: Performance): number {
  const perNote = SONG.notes.map((note) => {
    const sung = p.filter((f) => f.midi !== null && f.volume > 0 && f.t >= note.start && f.t < note.start + note.duration);
    if (sung.length === 0) return 6;
    const off = sung.reduce((s, f) => s + (f.midi! - note.midi), 0) / sung.length;
    return Math.abs(off - 12 * Math.round(off / 12));
  });
  return perNote.reduce((s, x) => s + x, 0) / perNote.length;
}

export const MIN_CORRELATION = 0.8;
export const MAX_WOBBLE = 2;

export const CHECKS: Check[] = [
  {
    id: 'same-song-same-score',
    title: 'Same singing, same score',
    question: 'If exactly the same performance is scored twice, is the score the same?',
    run: (score, seed) =>
      relation(score, many(seed), (p) => p, (a, b) => a === b, (a, b) => `The same recording scored ${a}, then ${b}.`) ?? {
        passed: true,
        evidence: `${TRIES} recordings, each scored twice: identical every time.`,
      },
  },
  {
    id: 'silence-scores-zero',
    title: 'Silence scores zero',
    question: 'If nobody sings at all, does the machine give zero?',
    run: (score) => {
      const s = score(silence());
      return s === 0 ? { passed: true, evidence: 'A silent performance scored 0.' } : { passed: false, evidence: `Not one note was sung, and it still scored ${s}.` };
    },
  },
  {
    id: 'perfect-scores-100',
    title: 'Perfect singing scores 100',
    question: 'If every note is right and held, does it get full marks?',
    run: (score) => {
      const s = score(sing(() => ({ offset: 0, volume: 0.5, coverage: 1 })));
      return s === 100 ? { passed: true, evidence: 'Every note on pitch scored 100.' } : { passed: false, evidence: `Every note on pitch scored only ${s}.` };
    },
  },
  {
    id: 'louder-is-not-better',
    title: 'Shouting doesn’t help',
    question: 'If someone sings the same notes louder, does the score stay the same?',
    run: (score, seed) =>
      relation(score, many(seed + 1), (p) => louder(p, 1), (a, b) => a === b, (a, b) => `Singing the same notes louder changed the score from ${a} to ${b}.`) ?? {
        passed: true,
        evidence: `${TRIES} performances sung louder: no score changed.`,
      },
  },
  {
    id: 'octave-is-fine',
    title: 'Any octave counts',
    question: 'If someone sings the same tune an octave lower (a deeper voice), is the score the same?',
    run: (score, seed) =>
      relation(score, many(seed + 2), (p) => transpose(p, -12), (a, b) => a === b, (a, b) => `The same tune an octave lower changed the score from ${a} to ${b}.`) ?? {
        passed: true,
        evidence: `${TRIES} performances moved down an octave: no score changed.`,
      },
  },
  {
    id: 'closer-is-never-worse',
    title: 'Getting closer never costs points',
    question: 'If one note is sung closer to the right pitch, can the score only stay the same or go up?',
    run: (score, seed) =>
      relation(score, many(seed + 3), (p, i) => nudgeTowardsTune(p, i % SONG.notes.length), (a, b) => b >= a, (a, b) => `Singing a note closer to the tune dropped the score from ${a} to ${b}.`) ?? {
        passed: true,
        evidence: `${TRIES} performances with one note moved closer to the tune: never a lower score.`,
      },
  },
  {
    id: 'steady-timing',
    title: 'Steady under tiny timing slips',
    question: 'If everything is sung 20 ms early or late (far too small to hear), does the score barely move?',
    run: (score, seed) =>
      relation(
        score,
        many(seed + 4),
        (p, i) => shiftTime(p, i % 2 ? 20 : -20),
        (a, b) => Math.abs(a - b) <= MAX_WOBBLE,
        (a, b) => `Shifting the timing by 20 ms moved the score from ${a} to ${b}.`,
      ) ?? { passed: true, evidence: `${TRIES} performances shifted by 20 ms: the score moved by at most ${MAX_WOBBLE} points.` },
  },
  {
    id: 'score-follows-singing',
    title: 'Better singing, higher score',
    question: 'Across 300 random singers, do the people who sing better actually score higher?',
    run: (score, seed) => {
      const perfs = many(seed + 5, 300);
      const rho = spearman(
        perfs.map((p) => -semitonesOff(p)),
        perfs.map((p) => score(p)),
      );
      const shown = rho.toFixed(2);
      return rho >= MIN_CORRELATION
        ? { passed: true, evidence: `Rank correlation between singing and score: ${shown} (needs at least ${MIN_CORRELATION}).` }
        : { passed: false, evidence: `Rank correlation between singing and score: ${shown}. ${Math.abs(rho) < 0.2 ? 'The score has almost nothing to do with the singing.' : `Needs at least ${MIN_CORRELATION}.`}` };
    },
  },
];

export interface AuditReport {
  results: CheckResult[];
  passed: number;
  verdict: 'fair' | 'rigged' | 'questionable';
}

/**
 * Fair: passes everything. Rigged: the score doesn't follow the singing, whatever else it passes
 * (a machine that always says 50 is perfectly consistent and passes most relations, but it isn't listening).
 * Questionable: it listens, but breaks at least one rule.
 */
export function runAudit(score: Scorer, seed = 2026): AuditReport {
  const results = CHECKS.map((c) => ({ id: c.id, title: c.title, question: c.question, ...c.run(score, seed) }));
  const passed = results.filter((r) => r.passed).length;
  const listens = results.find((r) => r.id === 'score-follows-singing')!.passed;
  const verdict = passed === results.length ? 'fair' : listens ? 'questionable' : 'rigged';
  return { results, passed, verdict };
}
