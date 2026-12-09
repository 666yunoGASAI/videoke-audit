import { freezeTime } from '../videoke';
import { expect, test } from '@playwright/test';

test('the audit calls the classic machine rigged and the fair scorer fair, with evidence @smoke', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/audit');
  await page.getByRole('button', { name: 'Run the audit' }).click();
  await expect(page.getByTestId('verdict-classic')).toHaveText('Rigged');
  await expect(page.getByTestId('verdict-fair')).toHaveText('Fair');
  await expect(page.getByTestId('passed-classic')).toHaveText('Passed 0 of 8 checks');
  await expect(page.getByTestId('passed-fair')).toHaveText('Passed 8 of 8 checks');
  await expect(page.getByTestId('check-row')).toHaveCount(8);
  await expect(page.locator('[data-testid="classic-result"][data-passed="true"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="fair-result"][data-passed="false"]')).toHaveCount(0);
  await expect(page.locator('[data-check="silence-scores-zero"] [data-testid="classic-result"]')).toContainText(/Not one note was sung, and it still scored \d+\./);
  await expect(page.getByRole('button', { name: 'Run it again' })).toBeEnabled();
});

test('the result screen links to the audit', async ({ page }) => {
  await freezeTime(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Perfect Pedro/ }).click();
  await page.clock.runFor(3100);
  await page.getByRole('button', { name: 'Skip to the scores' }).click();
  await page.clock.runFor(2500);
  await page.getByRole('link', { name: 'Why so different? See the audit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The audit' })).toBeVisible();
});
