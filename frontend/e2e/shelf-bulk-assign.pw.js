import { test, expect } from '@playwright/test';

// Vòng quay giao kệ: mở ra có sẵn kệ + tất cả NV + hạn hôm nay → QUAY → GIAO (ít thao tác).
test('SM quay và giao toàn bộ kệ', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?audit=/admin/shelves&as=manager&store=VN0470');
  await page.getByTestId('bulk-assign-open').click();
  await expect(page.getByTestId('bulk-summary')).toContainText('8 người');
  // Cửa hàng mẫu đã có 1 kệ ("Kệ mát trái") nên phải bấm Sửa để đổi danh sách.
  await expect(page.getByTestId('bulk-summary')).toContainText('1 kệ');
  await page.getByTestId('bulk-edit').click();
  await page.getByTestId('bulk-shelves').fill('Kệ mát trái\nKệ mát phải\nQuầy bánh\nKệ nước\nKệ snack');
  await expect(page.getByTestId('bulk-summary')).toContainText('5 kệ');

  await page.getByTestId('bulk-spin').click();
  await expect(page.getByTestId('bulk-wheel-result')).toContainText('Đã chia xong', { timeout: 15000 });
  await expect(page.getByTestId('bulk-plan').locator('select')).toHaveCount(5);

  await page.getByTestId('bulk-save').click();
  await expect(page.getByText('Đã giao 5 kệ')).toBeVisible();
  await expect(page.getByText('Kệ snack').first()).toBeVisible();
});

test('Bỏ qua khi đang quay thì chia nhanh phần còn lại', async ({ page }) => {
  await page.goto('/?audit=/admin/shelves&as=manager&store=VN0470');
  await page.getByTestId('bulk-assign-open').click();
  await page.getByTestId('bulk-edit').click();
  await page.getByTestId('bulk-shelves').fill('A\nB\nC\nD\nE\nF');
  await page.getByTestId('bulk-spin').click();
  await expect(page.getByTestId('bulk-wheel-result')).toContainText('Đang quay');
  await page.getByTestId('bulk-skip').click();
  await expect(page.getByTestId('bulk-save')).toHaveText('GIAO 6 KỆ', { timeout: 10000 });
});
