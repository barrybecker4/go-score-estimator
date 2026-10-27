import { expect, test } from '@playwright/test';

test('loads the editor and changes a point', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Go Score Estimator' })).toBeVisible();
  const point = page.getByRole('button', { name: 'Row 1, column 1: empty' });
  const target = await point.boundingBox();
  expect(target?.width).toBeGreaterThanOrEqual(44);
  expect(target?.height).toBeGreaterThanOrEqual(44);

  await point.click();
  await expect(page.getByRole('button', { name: 'Row 1, column 1: black' })).toBeVisible();
});
