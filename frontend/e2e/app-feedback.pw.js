import { test, expect } from '@playwright/test';

// Nút "Đánh giá & góp ý app": NV chọn mặt cười → thẻ → Gửi; Admin thấy trên Tổng quan.
test('NV gửi đánh giá app', async ({ page }) => {
  await page.goto('/?audit=/employee/home&as=employee');
  const open = page.getByTestId('app-feedback-open');
  await expect(open).toBeVisible();
  await open.click();
  const dlg = page.getByTestId('app-feedback-dialog');
  await dlg.getByTestId('app-feedback-send').click();
  await expect(dlg.getByRole('alert')).toContainText('Chọn 1 mặt cười');
  await dlg.getByRole('button', { name: 'Tốt', exact: true }).click();
  await dlg.getByRole('button', { name: 'Muốn thêm chức năng' }).click();
  await dlg.getByLabel('Góp ý thêm').fill('Thêm nhắc ca qua Zalo');
  await dlg.getByTestId('app-feedback-send').click();
  await expect(page.getByTestId('app-feedback-done')).toBeVisible();
  await page.getByRole('button', { name: 'Xong' }).click();
  await expect(dlg).toHaveCount(0);
});

test('Admin thấy thẻ góp ý trên Tổng quan', async ({ page }) => {
  await page.goto('/?audit=/admin/dashboard&as=admin');
  await expect(page.getByTestId('app-feedback-card')).toContainText('Chưa có góp ý nào');
  await page.getByTestId('app-feedback-open').click();
  await page.getByRole('button', { name: 'Rất tốt' }).click();
  await page.getByTestId('app-feedback-send').click();
  await expect(page.getByTestId('app-feedback-done')).toBeVisible();
});
