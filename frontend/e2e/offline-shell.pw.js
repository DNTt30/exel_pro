import { test, expect } from '@playwright/test';

// Bản build thật: mở app 1 lần khi có mạng → service worker lưu app → tắt mạng, mở lại vẫn chạy (không phải trang lỗi trình duyệt).
test('mở lại app khi mất mạng sau lần mở đầu có mạng', async ({ page, context }) => {
  const external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') { external.push(url.hostname); return route.abort(); }
    return route.continue();
  });
  await page.goto('/exel_pro/');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker?.ready), null, { timeout: 30000 });
  await page.reload(); // lần 2: service worker đã điều khiển trang, tự lưu các file JS/CSS
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  const onlineText = (await page.locator('#root').innerText()).trim();
  expect(onlineText.length).toBeGreaterThan(10);

  await context.setOffline(true);
  const failed = [];
  page.on('requestfailed', r => failed.push(r.url().replace(/^.*\/exel_pro\//, '')));
  page.on('pageerror', e => failed.push('ERR ' + e.message));
  await page.reload();
  await page.waitForTimeout(6000);
  console.log('FAILED_REQUESTS', JSON.stringify(failed));
  await expect(page.getByText('Đang tải ứng dụng')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#root')).not.toBeEmpty({ timeout: 20000 });
  await expect(page.getByText('Chưa tải được ứng dụng')).toHaveCount(0);
  const offlineText = (await page.locator('#root').innerText()).trim();
  expect(offlineText.length).toBeGreaterThan(10);
  await page.screenshot({ path: '../artifacts/offline-playwright/offline-shell.png' });
});
