/**
 * The test sings into the microphone: it writes a WAV of the melody and gives it to
 * Chromium as a fake microphone, so the real pitch detection runs end to end.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { scores } from '../videoke';

const RATE = 44100;
const NOTES: [number, number][] = [
  [60, 1], [60, 1], [67, 1], [67, 1], [69, 1], [69, 1], [67, 2],
  [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 2],
];

/** 3 s of silence (the countdown), then the tune in a voice-like tone, each note 85% held. */
function writeWav(file: string, transpose = 0) {
  const samples: number[] = [];
  const push = (ms: number, f: (i: number) => number) => {
    const n = Math.round((ms / 1000) * RATE);
    for (let i = 0; i < n; i++) samples.push(f(i));
  };
  push(3000, () => 0);
  for (const [midi, beats] of NOTES) {
    const hz = 440 * 2 ** ((midi + transpose - 69) / 12);
    const ms = beats * 600;
    push(ms * 0.85, (i) => 0.25 * (Math.sin((2 * Math.PI * hz * i) / RATE) + 0.4 * Math.sin((4 * Math.PI * hz * i) / RATE) + 0.2 * Math.sin((6 * Math.PI * hz * i) / RATE)));
    push(ms * 0.15, () => 0);
  }
  push(1000, () => 0);
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); // PCM
  data.writeUInt16LE(1, 22); // mono
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s * 32767))), 44 + i * 2));
  fs.writeFileSync(file, data);
}

const wav = path.join(os.tmpdir(), 'videoke-twinkle.wav');
writeWav(wav);

test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] },
  permissions: ['microphone'],
});

test('a voice singing the tune into the microphone scores high on the fair scorer', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Fake microphone input is a Chromium feature');
  test.setTimeout(45_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Sing into the microphone' }).click();
  await expect(page.getByText('Listening… sing along with the lit words.')).toBeVisible();
  const s = await scores(page, 25_000); // real time: 3 s countdown + 9.6 s song + scoring
  expect(s.fair).toBeGreaterThanOrEqual(85);
  expect(s.notes).toMatch(/^1[2-4] of 14 notes on pitch/);
});
