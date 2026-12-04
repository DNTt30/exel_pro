import { test, expect } from '@playwright/test';

// NV tự tạo bảng kiểm date cho chính mình khi SM chỉ dặn miệng (03/12/2026).
test('NV tự tạo bảng kiểm date rồi ghi luôn', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  await page.getByTestId('self-shelf-open').click();
  const form = page.getByTestId('self-shelf-form');
  await expect(page.getByLabel('Tên bảng kiểm date')).toHaveValue(/^Kiểm date \d\d\/\d\d$/);
  await page.getByLabel('Tên bảng kiểm date').fill('Kiểm date kệ bánh');
  await form.getByTestId('self-shelf-create').click();

  await expect(page.getByText('Đã tạo "Kiểm date kệ bánh". Ghi date rồi bấm Lưu bảng.')).toBeVisible();
  await expect(page.locator('#shelf-editor-panel')).toContainText('Bảng date · Kiểm date kệ bánh');
  // Ghi 1 SP bằng nhập nhanh rồi lưu
  await page.getByLabel('Hạn sử dụng nhập nhanh').fill('1512');
  await page.getByLabel('Mã sản phẩm nhập nhanh').fill('8934673111119');
  await page.getByLabel('Số lượng nhập nhanh').fill('5');
  await page.getByLabel('Số lượng nhập nhanh').press('Enter');
  await page.getByRole('button', { name: 'Lưu bảng' }).click();
  await expect(page.getByText(/Đã lưu bảng date kệ: Kiểm date kệ bánh/)).toBeVisible();
  // Bảng mới nằm trong danh sách kệ của NV
  await expect(page.getByText('Kiểm date kệ bánh').first()).toBeVisible();
});

test('Mã từ trang Quét → NV tạo bảng mới chứa sẵn các mã', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  await page.evaluate(() => sessionStorage.setItem('scan-to-shelf-v1', JSON.stringify({ at: Date.now(), codes: [{ code: '8934673222228', count: 2 }, { code: '8934673123456', count: 1 }] })));
  await page.reload();
  await expect(page.getByTestId('scan-pending-banner')).toContainText('hoặc tạo bảng mới');
  await page.getByTestId('scan-pending-new').click();
  await expect(page.getByTestId('self-shelf-form')).toContainText('2 mã vừa quét sẽ được thêm vào bảng mới.');
  await page.getByTestId('self-shelf-create').click();
  await expect(page.getByText(/với 2 mã\. Nhập hạn dùng rồi bấm Lưu bảng\./)).toBeVisible();
  await expect(page.getByTestId('scan-pending-banner')).toHaveCount(0);
  await expect(page.getByTestId('scan-pending-add')).toHaveCount(0);
  const rows = page.locator('#shelf-editor-panel table tbody tr:has(input)');
  await expect(rows.filter({ has: page.locator('input[value="SP 222228"]') }).locator('input[value="2"]')).toHaveCount(1);
  await expect(rows.filter({ has: page.locator('input[value="Sữa chua Vinamilk"]') })).toHaveCount(1); // tên lấy theo mã đã có ở CH
});
