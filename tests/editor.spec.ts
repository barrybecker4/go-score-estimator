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

test('keeps a 19 by 19 board scrollable within the mobile page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: '19×19' }).click();

  const boardViewport = page.getByRole('region', { name: 'Scrollable 19 by 19 Go board' });
  await expect(boardViewport).toBeVisible();
  expect(await boardViewport.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth
    )
  ).toBe(true);

  const farPoint = page.getByRole('button', { name: 'Row 19, column 19: empty' });
  await farPoint.click();
  await expect(page.getByRole('button', { name: 'Row 19, column 19: black' })).toBeVisible();
});
