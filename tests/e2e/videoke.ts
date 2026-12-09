/** Helpers: the song as key presses, and the result screen. */
import { expect, type Page } from '@playwright/test';

/**
 * Installs a fake clock and PAUSES it, so time only moves when the test calls runFor().
 * (An installed clock that isn't paused still ticks in real time: a slow step in the
 * middle of a song, like a screenshot, would shift every note after it.)
 */
export async function freezeTime(page: Page) {
  await page.clock.install({ time: new Date('2026-12-09T20:00:00+08:00') });
  await page.clock.pauseAt(new Date('2026-12-09T20:00:01+08:00'));
}

/** Twinkle, Twinkle as computer keys and beats (one beat = 600 ms). */
export const TUNE: [string, number][] = [
  ['a', 1], ['a', 1], ['g', 1], ['g', 1], ['h', 1], ['h', 1], ['g', 2],
  ['f', 1], ['f', 1], ['d', 1], ['d', 1], ['s', 1], ['s', 1], ['a', 2],
];

/**
 * Sings on the computer keyboard with the browser clock under the test's control:
 * every key is held for its exact beat, so the run is the same every time.
 */
export async function singWithKeys(page: Page, tune: [string, number][] = TUNE, duringNote?: (index: number) => Promise<void>) {
  await page.getByRole('button', { name: 'Sing with the keyboard' }).click();
  await page.clock.runFor(3000); // the 3-2-1 countdown
  for (const [index, [key, beats]] of tune.entries()) {
    await page.keyboard.down(key);
    await duringNote?.(index);
    await page.clock.runFor(beats * 600 - 60);
    await page.keyboard.up(key);
    await page.clock.runFor(60);
  }
  await page.clock.runFor(2500); // the end of the song, then the drum roll
}

export async function scores(page: Page, timeout = 5_000) {
  await expect(page.getByRole('heading', { name: /same singing, two machines/ })).toBeVisible({ timeout });
  return {
    classic: Number(await page.getByTestId('classic-score').getAttribute('data-final')),
    fair: Number(await page.getByTestId('fair-score').textContent()),
    notes: await page.getByTestId('notes-on-pitch').textContent(),
  };
}
