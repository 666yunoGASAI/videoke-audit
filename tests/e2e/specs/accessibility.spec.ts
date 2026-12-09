import AxeBuilder from '@axe-core/playwright';
import { freezeTime } from '../videoke';
import { expect, test, type Page } from '@playwright/test';

/** axe-core uses timers itself, so time has to be flowing while it scans. */
async function scan(page: Page) {
  await page.clock.resume();
  return new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
}

test('the sing screen, singing, the result and the audit have no WCAG A/AA violations', async ({ page }) => {
  await freezeTime(page);
  await page.goto('/');
  expect((await scan(page)).violations).toEqual([]);
  await page.getByRole('button', { name: 'Sing with the keyboard' }).click();
  await page.clock.runFor(4000);
  expect((await scan(page)).violations).toEqual([]);
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: /Sigaw Sally/ }).click();
  await page.clock.runFor(3100);
  await page.getByRole('button', { name: 'Skip to the scores' }).click();
  await page.clock.runFor(2500);
  await expect(page.getByTestId('fair-score')).toBeVisible();
  expect((await scan(page)).violations).toEqual([]);
  await page.goto('/#/audit');
  await page.getByRole('button', { name: 'Run the audit' }).click();
  await page.clock.runFor(3000);
  await expect(page.getByTestId('verdict-fair')).toBeVisible();
  expect((await scan(page)).violations).toEqual([]);
});

test('the result heading takes focus, so a screen reader hears the scores', async ({ page }) => {
  await freezeTime(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Perfect Pedro/ }).click();
  await page.clock.runFor(3100);
  await page.getByRole('button', { name: 'Skip to the scores' }).click();
  await page.clock.runFor(2500);
  await expect(page.getByRole('heading', { name: /Perfect Pedro: same singing/ })).toBeFocused();
});
