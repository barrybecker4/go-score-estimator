import { expect, test } from '@playwright/test';

test('loads the editor and changes a point', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Go Score Estimator' })).toBeVisible();
  await page.getByRole('radio', { name: '9×9' }).click();
  await page.getByRole('button', { name: 'Place stones' }).click();
  const board = page.getByRole('group', { name: '9 by 9 editable board' });
  const boardBox = await board.boundingBox();
  const viewport = page.viewportSize();
  expect(boardBox?.width).toBeGreaterThan(0);
  expect(boardBox!.width).toBeLessThanOrEqual(viewport!.width);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth
    )
  ).toBe(true);

  const point = page.getByRole('button', { name: 'Row 1, column 1: empty' });
  await point.click();
  await expect(page.getByRole('button', { name: 'Row 1, column 1: black' })).toBeVisible();
});

test('fits a 19 by 19 board to the mobile page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Place stones' })).toBeDisabled();
  await page.getByRole('radio', { name: '19×19' }).click();
  await page.getByRole('button', { name: 'Place stones' }).click();

  const boardViewport = page.getByRole('region', { name: '19 by 19 Go board' });
  await expect(boardViewport).toBeVisible();
  expect(
    await boardViewport.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth
    )
  ).toBe(true);

  const farPoint = page.getByRole('button', { name: 'Row 19, column 19: empty' });
  await farPoint.click();
  await expect(page.getByRole('button', { name: 'Row 19, column 19: black' })).toBeVisible();
});
