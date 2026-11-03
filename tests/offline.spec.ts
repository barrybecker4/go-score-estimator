import { expect, test } from '@playwright/test';

test('installs an offline app shell and does not cache session photos', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    /manifest\.webmanifest$/
  );
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!(link instanceof HTMLLinkElement)) return null;
    const response = await fetch(link.href);
    return response.json();
  });
  expect(manifest.display).toBe('standalone');
  expect(manifest.theme_color).toBe('#5a3514');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls: string[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(request.url);
    }
    return urls;
  });
  expect(cached.some((url) => url.includes('opencv'))).toBe(true);
  expect(cached.some((url) => url.endsWith('.wasm'))).toBe(true);
  expect(cached.every((url) => !url.startsWith('blob:') && !url.startsWith('data:'))).toBe(true);

  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Go Score Estimator' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place stones by hand instead' })).toBeVisible();
});

test('shows the install banner on a phone and keeps Not now after reload', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByTestId('install-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Install for full screen');
  await page.getByTestId('install-banner-dismiss').click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('install-banner')).toHaveCount(0);
});
