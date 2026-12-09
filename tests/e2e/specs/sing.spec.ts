/** Singing in the browser, with the clock under the test's control. */
import { expect, test } from '@playwright/test';
import { TUNE, freezeTime, scores, singWithKeys } from '../videoke';

test.beforeEach(async ({ page }) => {
  await freezeTime(page);
  await page.goto('/');
});

test.describe('Singing with the keyboard', () => {
  test('every note right: the fair scorer gives 100 @smoke', async ({ page }) => {
    await singWithKeys(page);
    const s = await scores(page);
    expect(s.fair).toBe(100);
    expect(s.notes).toBe('14 of 14 notes on pitch');
    expect(s.classic).toBeGreaterThanOrEqual(50);
  });

  test('a slow moment mid-song (real time passing) changes nothing: time only moves when the test says', async ({ page }) => {
    await singWithKeys(page, TUNE, async (i) => {
      if (i === 4) await page.waitForTimeout(700); // a real-time stall, longer than a whole beat
    });
    expect((await scores(page)).fair).toBe(100);
  });

  test('the same tune an octave up still counts', async ({ page }) => {
    // K is the C above: sing every C an octave high.
    await singWithKeys(page, TUNE.map(([k, b]) => [k === 'a' ? 'k' : k, b]));
    expect((await scores(page)).fair).toBe(100);
  });

  test('one wrong note held all song: the fair scorer notices, the classic machine doesn’t', async ({ page }) => {
    await singWithKeys(page, TUNE.map(([, b]) => ['j', b]));
    const s = await scores(page);
    expect(s.fair).toBeLessThan(30);
    expect(s.classic).toBeGreaterThanOrEqual(70);
    await expect(page.getByRole('listitem').filter({ hasText: 'star,' })).toContainText('semitones sharp');
  });

  test('the lyrics and pitch lane follow the song', async ({ page }) => {
    await page.getByRole('button', { name: 'Sing with the keyboard' }).click();
    await expect(page.getByTestId('countdown')).toHaveText('3');
    await page.clock.runFor(1000);
    await expect(page.getByTestId('countdown')).toHaveText('2');
    await page.clock.runFor(2000 + 1300); // into the third note
    await expect(page.locator('.lane-note-now')).toHaveCount(1);
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(page.getByRole('heading', { name: /Sing, then see/ })).toBeVisible();
  });
});

test.describe('Sample singers', () => {
  test('Tahimik Tom sings nothing: zero from the fair scorer, a pass mark from the classic machine', async ({ page }) => {
    await page.getByRole('button', { name: /Tahimik Tom/ }).click();
    await page.clock.runFor(3100);
    await page.getByRole('button', { name: 'Skip to the scores' }).click();
    await page.clock.runFor(2500);
    const s = await scores(page);
    expect(s.fair).toBe(0);
    expect(s.notes).toBe('0 of 14 notes on pitch · 14 not sung');
    expect(s.classic).toBeGreaterThanOrEqual(52);
    expect(s.classic).toBeLessThanOrEqual(68);
  });

  test('Sigaw Sally shouts off-key: the classic machine loves it', async ({ page }) => {
    await page.getByRole('button', { name: /Sigaw Sally/ }).click();
    await page.clock.runFor(3000 + 9600 + 400 + 2500); // the whole song, no skipping
    const s = await scores(page);
    expect(s.fair).toBe(0);
    expect(s.classic).toBeGreaterThanOrEqual(90);
    await page.clock.runFor(1500); // let the LED count up
    await expect(page.locator('.classic-message')).toHaveText('Ang galing mo! Pang-concert!');
  });

  test('Octave Olga sings low and still gets full marks', async ({ page }) => {
    await page.getByRole('button', { name: /Octave Olga/ }).click();
    await page.clock.runFor(3100);
    await page.getByRole('button', { name: 'Skip to the scores' }).click();
    await page.clock.runFor(2500);
    expect((await scores(page)).fair).toBe(100);
    await page.getByRole('button', { name: 'Sing again' }).click();
    await expect(page.getByRole('heading', { name: /Sing, then see/ })).toBeVisible();
  });
});

test('a blocked microphone is explained, with a way forward', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sing into the microphone' }).click();
  await expect(page.getByRole('alert')).toHaveText('The microphone is blocked. Allow it in the address bar, or sing with your keyboard instead.');
});
