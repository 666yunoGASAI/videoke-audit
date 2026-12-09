# Rigged ba ang Videoke? 🎤

[![CI](https://github.com/666yunoGASAI/videoke-audit/actions/workflows/ci.yml/badge.svg)](https://github.com/666yunoGASAI/videoke-audit/actions/workflows/ci.yml)

**Every Filipino has wondered why the videoke gave 98 to the tito who shouted the whole song. This project sings to two scorers, then audits them, and proves which one actually listens.**

> **Try it:** _add your Vercel link here_ · Pick **Sigaw Sally**, then open **Audit**.

![Singing on the videoke screen](docs/sing.png)

---

## The idea

A videoke score has **no right answer to compare against**. You can't write `expect(score).toBe(87)`. That's the same problem QA faces with AI chatbots, search ranking and recommendation engines: systems where "correct" is fuzzy.

The answer is two techniques most test suites never use:

- **Metamorphic testing**: instead of checking a score, check a *relation* between scores. Sing the same notes louder, and an honest scorer gives the same score. Sing them an octave lower (a deeper voice) and it's still right. Sing one note closer to the tune and the score can't go down.
- **Statistical testing**: across 300 generated singers, the better ones must score higher (rank correlation ≥ 0.8).

## What's in it

| | |
|---|---|
| 📺 **A videoke screen** | Song number, lyrics that fill yellow as you sing, and a pitch lane that draws your voice against the melody |
| 🎹 **Three ways to sing** | Hold computer keys (A S D F G H), sing into the **microphone** (real pitch detection in the browser: YIN algorithm, nothing recorded or sent), or let a **sample singer** try |
| 🎭 **Sample singers** | Perfect Pedro, Octave Olga (right notes, an octave down), Sintunado Sam (always off), Sigaw Sally (off-key and loud), Tahimik Tom (silent) |
| 🔴 **The Classic machine** | Scores the way videoke *feels*: a generous base, a big bonus for loudness, a random wobble. It never looks at pitch. A caricature written to be caught |
| 📄 **The Fair scorer** | Judges every note: was it sung, and how close was the pitch (octave-free, ±50 cents is on pitch) |
| 🔍 **The audit** | Eight checks run on both, with evidence for every verdict |

![Same singing, two machines](docs/result.png)

## The audit

| Check | The relation | Classic machine | Fair scorer |
|---|---|---|---|
| Same singing, same score | Score the same recording twice | ❌ "scored 89, then 81" | ✅ |
| Silence scores zero | Nobody sings | ❌ "still scored 58" | ✅ |
| Perfect singing scores 100 | Every note right | ❌ | ✅ |
| Shouting doesn't help | Same notes, louder | ❌ "from 85 to 94" | ✅ |
| Any octave counts | Same tune, an octave lower | ❌ | ✅ |
| Getting closer never costs points | Move one note towards the tune | ❌ | ✅ |
| Steady under tiny timing slips | Everything 20 ms early or late | ❌ | ✅ |
| Better singing, higher score | 300 random singers, rank correlation | ❌ 0.14 | ✅ 0.99 |

**Verdict rule:** *Fair* passes everything. *Rigged* means the score doesn't follow the singing, whatever else it passes. *Questionable* means it listens but breaks a rule.

![The audit report](docs/audit.png)

## Test strategy

| Layer | Tool | Count | What it proves |
|---|---|---|---|
| Unit | Vitest | 52 | Pitch detection to within 0.1% (under 2 cents) on pure and voice-like tones, no octave errors; every scoring rule and boundary; every audit check and its evidence |
| Property-based | fast-check | 4 properties | For **any** generated performance the fair score is 0–100, ignores octave and loudness, never drops when a note gets closer, and moves ≤ 2 points under timing slips |
| End-to-end | Playwright | 14 scenarios × 4 browsers | Singing with the keyboard under a frozen clock, every sample singer, the audit page |
| **Microphone** | Playwright + Chromium fake audio | 1 | The test **writes a WAV of a voice singing the tune** and feeds it to Chromium as the microphone, so the real pitch detection runs end to end |
| Accessibility | axe-core | 2 | WCAG 2.1 A/AA on every screen; the result heading takes focus so screen readers hear the scores |
| Mutation testing | Stryker | 582 mutants | **91.6%** caught (100% on the song, 96.7% on the scorers). Most survivors are loop bounds in the pitch detector where a one-sample change gives the same pitch |

## What the testing actually found

1. **My own fair scorer "failed" its audit on the first run**: a 20 ms shift moved a score from 75 to 86. The real bug was in the test data. The random singer was choosing a new pitch every 30 ms instead of once per note, so each "note" was noise. Real singers hold a note; the generator now does too.
2. **A machine that always says 50 passes 5 of the 8 relations.** It's perfectly consistent, it just never listens. Relations alone can't catch that, so the audit also needs anchors (silence = 0, perfect = 100) and the statistical check, and "rigged" is defined as *the score doesn't follow the singing*.
3. **Taking the randomness out of the Classic machine doesn't make it fair.** With a fixed wobble it passes the four consistency checks and is still caught on the four that matter. Consistent isn't the same as correct.
4. **The keyboard tests were deterministic by luck.** Playwright's fake clock still ticks in real time unless it's paused. A slow screenshot mid-song shifted every later note (100 became 90–99). The clock is now paused and moves only when the test says, and a regression test stalls for 700 ms of real time mid-song to prove it.
5. **Loose tolerances hid untested code.** With pitch checked to 0.5%, mutation testing showed the interpolation step could be deleted with no test noticing. At 0.1% it can't.

## Run it locally

Requires **Node.js 20+**.

```bash
npm install
npx playwright install

npm run dev              # http://localhost:5173 (use Chrome for the microphone)
npm run test:unit        # unit + property tests
npm run test:e2e         # E2E on all 4 browsers (the microphone test runs in Chromium)
npm run test:e2e:ui      # watch the tests sing
npm run mutation         # Stryker; report in reports/mutation/index.html
```

## Project structure

```
src/
  lib/song.ts            # the melody (public domain), timing, note names
  lib/performance.ts     # frames, sample singers, random singers, transformations
  lib/scorers.ts         # the classic machine and the fair scorer
  lib/pitch.ts           # YIN pitch detection for the microphone
  lib/audit.ts           # the 8 checks, Spearman correlation, verdicts
  lib/audio.ts           # piano tones, sample singers' voices, microphone
  pages/, components/    # the videoke screen, LED digits, result, audit report
tests/
  unit/                  # Vitest + fast-check
  e2e/videoke.ts         # frozen clock, singing with keys
  e2e/specs/microphone.spec.ts   # the test that sings into the microphone
```

---

The song is "Twinkle, Twinkle, Little Star" (melody 1761, words 1806, public domain). The Classic machine is a caricature, not a copy of any real brand.

Built by **Akinon** · QA automation showcase
