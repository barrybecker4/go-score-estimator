import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('scores a manual board under both rules and downloads an SGF', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: /9×9/ }).click();
  await page.getByRole('button', { name: 'Place stones by hand instead' }).click();
  await page.getByRole('button', { name: 'Row 1, column 1: empty' }).click();
  await page.getByRole('button', { name: 'Row 1, column 2: empty' }).click();
  await page.getByRole('button', { name: 'Review groups' }).click();

  await expect(page.getByRole('region', { name: 'Group review' })).toBeVisible({ timeout: 15000 });
  await page.getByRole('radio', { name: 'All groups' }).click();
  const dead = page.getByRole('radio', { name: 'Dead' });
  await expect(dead).toBeVisible();
  if ((await dead.getAttribute('aria-checked')) !== 'true') {
    await dead.click();
  }
  await expect(dead).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: /See score/ }).click();
  await expect(page.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
  await expect(page.getByRole('heading', { name: /White wins by 8\.5/ })).toBeVisible();
  await expect(page.getByText('Estimate')).toBeVisible();
  await expect(page.getByText(/A photo can't show them/)).toBeVisible();

  await page.getByRole('radio', { name: 'Chinese area' }).click();
  await expect(page.getByRole('heading', { name: /White wins by 6\.5/ })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Stones' })).toBeVisible();

  await page.getByRole('radio', { name: 'Japanese territory' }).click();
  await page.getByRole('button', { name: /Back to/ }).click();
  await expect(page.getByRole('region', { name: 'Group review' })).toBeVisible();
  await page.getByRole('radio', { name: 'All groups' }).click();
  await expect(page.getByRole('radio', { name: 'Dead' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: /See score/ }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save SGF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('position.sgf');
  const path = await download.path();
  expect(path).toBeTruthy();
  const sgf = await readFile(path!, 'utf8');
  expect(sgf).toContain('GM[1]');
  expect(sgf).toContain('FF[4]');
  expect(sgf).toContain('SZ[9]');
  expect(sgf).toContain('KM[6.5]');
  expect(sgf).toContain('RU[Japanese]');
  expect(sgf).toContain('AB[aa][ba]');
  expect(sgf).toContain('MA[aa][ba]');
  expect(sgf).toContain('MA marks dead stones');
  expect(sgf).not.toContain(';B[');
  expect(sgf).not.toContain(';W[');
});
