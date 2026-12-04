import { test, expect } from '@playwright/test';

// Cầu nối: trang Quét mã vạch → chọn mã → "Vào bảng date" → Kệ & Date → mở bảng kệ → "Thêm vào bảng này".
// Không quét lại; số lần quét = số lượng; hạn dùng để trống; QR/chữ bị bỏ.
test('Đưa mã đã quét vào bảng date của kệ', async ({ page }) => {
  await page.goto('/?audit=/scan&as=employee');
  await page.evaluate(() => {
    const now = Date.now();
    const items = [
      { id: 'a', code: '8934673222228', format: 'ean_13', count: 3, note: '', firstAt: now, lastAt: now },
      { id: 'b', code: '8934673123456', format: 'ean_13', count: 1, note: '', firstAt: now - 1000, lastAt: now - 1000 },
      { id: 'c', code: 'https://example.com/x', format: 'qr_code', count: 1, note: '', firstAt: now - 2000, lastAt: now - 2000 },
      { id: 'd', code: '8930000999995', format: 'ean_13', count: 1, note: '', firstAt: now - 3000, lastAt: now - 3000 },
    ];
    localStorage.setItem('scan-history-v1', JSON.stringify({ lists: [{ id: 'l1', name: 'Lịch sử quét', createdAt: now, items }], activeId: 'l1' }));
    sessionStorage.removeItem('scan-to-shelf-v1');
  });
  await page.reload();

  // Chọn 3 mã (có 1 QR) → Vào bảng date; mã thứ 4 không chọn
  await page.getByLabel('Chọn mã 8934673222228').check();
  await page.getByLabel('Chọn mã 8934673123456').check();
  await page.getByLabel('Chọn mã https://example.com/x').check();
  await page.getByTestId('scan-to-shelf').click();
  await expect(page.getByText(/Đã chuẩn bị 2 mã \(bỏ 1 mã không phải mã hàng\)/)).toBeVisible();

  // Sang Kệ & Date: thông báo đầu trang
  await expect(page.getByTestId('scan-pending-banner')).toContainText('Có 2 mã');
  await page.getByRole('button', { name: 'Mở bảng' }).first().click();
  await expect(page.getByTestId('scan-pending-banner')).toHaveCount(0);
  await page.getByTestId('scan-pending-confirm').click();
  await expect(page.getByText('Đã thêm 2 mã. Nhập hạn dùng rồi bấm Lưu bảng.')).toBeVisible();
  await expect(page.getByTestId('scan-pending-add')).toHaveCount(0);

  // Bảng có: mã …222228 SL 3 (tên "SP 222228"); mã …123456 đã có trong kệ → dòng mới tên cũ, SL 1, hạn trống
  const rows = page.locator('table tbody tr:has(input)');
  const r1 = rows.filter({ has: page.locator('input[value="SP 222228"]') });
  await expect(r1).toHaveCount(1);
  await expect(r1.locator('input[value="3"]')).toHaveCount(1);
  await expect(rows.filter({ has: page.locator('input[value="Sữa chua Vinamilk"]') })).toHaveCount(2);
  await expect(rows.filter({ has: page.locator('input[value="SP 999995"]') })).toHaveCount(0); // mã không chọn

  // Mở lại trang Kệ: mã đã dùng, không hỏi lại
  await page.goto('/?audit=/employee/shelves&as=employee');
  await expect(page.getByRole('button', { name: 'Mở bảng' }).first()).toBeVisible();
  await expect(page.getByTestId('scan-pending-banner')).toHaveCount(0);
});
