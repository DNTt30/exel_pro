import { test, expect } from '@playwright/test';

// NV đăng ký ca ngay trong "Lịch cả cửa hàng" (02/12/2026): người dùng báo không đăng ký được ở đây.
test('NV đăng ký ca từ bảng cả cửa hàng', async ({ page }, info) => {
  await page.goto('/?audit=/employee/schedule&as=employee');
  await page.getByTestId('store-schedule-tab').click();
  const hint = page.getByTestId('store-register-hint');
  await expect(hint).toBeVisible();
  if (await page.getByTestId('go-register-next-week').count()) await page.getByTestId('go-register-next-week').click();
  await expect(hint).toContainText('chạm vào ô');
  test.skip(info.project.name !== 'mobile', 'Máy tính: dòng của mình trong bảng lớn vẫn sửa trực tiếp như cũ');
  await page.getByTestId('register-cell-T4').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Thứ Tư');
  await dialog.getByRole('button', { name: /Chiều/ }).first().click();
  await expect(dialog.getByRole('button', { name: /Chiều/ }).first()).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Ngày sau' }).click();
  await expect(dialog).toContainText('Thứ Năm');
  await dialog.getByRole('button', { name: /Nghỉ/ }).click();
  await dialog.getByTestId('register-day-done').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('register-cell-T4')).toContainText('14-22');
  await expect(page.getByTestId('register-cell-T5')).toContainText('OFF');
});
