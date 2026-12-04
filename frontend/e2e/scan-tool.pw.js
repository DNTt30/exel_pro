import { test, expect } from '@playwright/test';

// Trang "Quét mã vạch" kiểu app Scanner: quét hàng loạt vào danh sách lưu trên máy,
// mỗi mã copy / tìm web / chia sẻ / ghi chú; mã đã chọn: copy, chia sẻ, xuất file CSV (định dạng Barcode Scanners), xóa.
test.use({
  permissions: ['camera', 'clipboard-read', 'clipboard-write'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

const scan = (page, code, format = 'ean_13') => page.evaluate(d => window.dispatchEvent(new CustomEvent('sandbox-barcode', { detail: d })), { code, format });

test('Quét, lưu trên máy, chạm mã để copy / tìm web, xuất file CSV', async ({ page }) => {
  await page.goto('/?audit=/scan&as=employee');
  await page.evaluate(() => localStorage.removeItem('scan-history-v1'));
  await page.reload();

  // Tối giản: không hỏi "quét để làm gì", không chia danh sách
  await expect(page.getByTestId('scan-presets')).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(0);

  // Mở camera: chỉ có quét. Quét được 1 mã → DỪNG, hiện mã + Copy/Tìm web/Chia sẻ → "Xong, quét tiếp".
  await page.getByTestId('scan-start').click();
  await expect(page.getByTestId('scanner-status')).toHaveText('Đưa mã vạch vào giữa khung', { timeout: 20000 });
  await expect(page.getByTestId('scanner-continuous')).toHaveCount(0);
  const last = page.getByTestId('scanner-last');
  const next = page.getByTestId('scanner-next');
  await scan(page, '8934673222228');
  await expect(page.getByTestId('scanner-status')).toHaveText('Đã quét được mã');
  await expect(page.getByTestId('scanner-ok')).toBeVisible(); // dấu ✓ xanh giữa khung
  await expect(last).toContainText('8934673222228');
  await expect(last).toContainText('Đã lưu');
  await expect(last.getByRole('link', { name: 'Tìm web' })).toHaveAttribute('href', 'https://www.google.com/search?q=8934673222228');
  await expect(last.getByRole('button', { name: 'Copy' })).toBeVisible();
  await expect(last.getByRole('button', { name: 'Chia sẻ' })).toBeVisible();
  await scan(page, '8934673333337'); // đang dừng → chưa nhận
  await expect(last).toContainText('8934673222228');
  await next.click();
  await expect(last).toHaveCount(0);
  await scan(page, '8934673222228'); // camera còn chĩa vào mã cũ ngay sau khi bấm Xong → không tính lại
  await expect(last).toHaveCount(0);
  await scan(page, '8934673333337');
  await expect(last).toContainText('8934673333337');
  await next.click();
  await scan(page, 'https://example.com/sp-1', 'qr_code');
  await expect(last.getByRole('link', { name: 'Mở link' })).toHaveAttribute('href', 'https://example.com/sp-1');
  await next.click();
  await scan(page, '8934673222229'); // đọc nhầm → bỏ
  await expect(last).toHaveCount(0);
  await page.waitForTimeout(1600);
  await scan(page, '8934673222228');
  await expect(last).toContainText('lần 2');
  await next.click();
  await expect(page.getByTestId('scanner-log').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('scanner-done')).toHaveText('Đóng camera · đã quét 4 lần');
  await page.getByTestId('scanner-done').click();

  const items = page.getByTestId('scan-item');
  await expect(items).toHaveCount(3);
  await expect(page.getByText('Đã quét · 3')).toBeVisible();
  await expect(items.first()).toContainText('8934673222228');
  await expect(items.first().getByTestId('scan-item-count')).toHaveText('×2');

  // Chạm 1 mã mới hiện nút
  await expect(page.getByTestId('scan-item-search')).toHaveCount(0);
  await items.first().getByRole('button', { name: /8934673222228/ }).click();
  await expect(items.first().getByTestId('scan-item-search')).toHaveAttribute('href', 'https://www.google.com/search?q=8934673222228');
  await items.first().getByLabel(/Ghi chú mã/).fill('giá mới 15.000');
  await items.nth(1).getByRole('button', { name: /example/ }).click();
  await expect(items.nth(1).getByTestId('scan-item-search')).toHaveText('Mở link');

  // Gõ tay, rồi tải lại trang vẫn còn (lưu trên máy)
  await page.getByLabel('Gõ mã vạch').fill('ABC-001');
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(items).toHaveCount(4);
  await page.reload();
  await expect(page.getByTestId('scan-item')).toHaveCount(4);
  await expect(page.getByTestId('scan-item').nth(1)).toContainText('giá mới 15.000');

  // Chưa chọn → không có thanh Copy / Chia sẻ / Xuất file / Xóa
  await expect(page.getByTestId('scan-pick-bar')).toHaveCount(0);
  const list = page.getByTestId('scan-item');

  // Quét 4 lấy 2: tích 2 mã → thanh hiện, chỉ áp dụng cho mã đã chọn
  await page.getByLabel('Chọn mã 8934673222228').check();
  await page.getByLabel('Chọn mã 8934673333337').check();
  await expect(page.getByTestId('scan-pick-count')).toHaveText('Đã chọn 2 mã');
  await page.getByTestId('scan-copy-all').click();
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r/g, ''))).toBe('8934673222228\n8934673333337');
  // Xuất file CSV đúng định dạng app "Barcode Scanners" (file mẫu người dùng gửi)
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scan-export-csv').click()]);
  expect(csv.suggestedFilename()).toMatch(/^BarcodeScannersHistory_\d+\.csv$/);
  const text = await (await csv.createReadStream()).toArray().then(c => Buffer.concat(c).toString('utf8'));
  const lines = text.split('\n');
  expect(lines[0]).toMatch(/^"BarcodeScanners History","\d{1,2}\/\d{1,2}\/\d\d, \d\d:\d\d"$/);
  expect(lines.slice(1, 3)).toEqual(['""', '"Symbology","Code","Timestamp","Date"']);
  expect(lines[3]).toMatch(/^"UPC-EAN-EAN 13","8934673222228","\d{10}\.\d{6}","\d{1,2}\/\d{1,2}\/\d\d, \d\d:\d\d"$/);
  expect(lines[4]).toMatch(/^"UPC-EAN-EAN 13","8934673333337",/);
  expect(lines).toHaveLength(7); // tiêu đề, trống, cột, 2 mã đã chọn, trống, tên app
  await expect(page.getByText('Đã xuất file 2 mã')).toBeVisible();

  // Xóa mã đã chọn rồi hoàn tác
  await page.getByTestId('scan-delete-picked').click();
  await expect(list).toHaveCount(2);
  await expect(page.getByTestId('scan-pick-bar')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(list).toHaveCount(4);

  // Chọn tất cả / bỏ chọn tất cả
  await page.getByTestId('scan-select-all').click();
  await expect(page.getByTestId('scan-pick-count')).toHaveText('Đã chọn 4 mã');
  await page.getByTestId('scan-select-all').click();
  await expect(page.getByTestId('scan-pick-bar')).toHaveCount(0);

  // Muốn xóa hết: Chọn tất cả → Xóa
  await page.getByTestId('scan-select-all').click();
  await page.getByTestId('scan-delete-picked').click();
  await expect(list).toHaveCount(0);
});
