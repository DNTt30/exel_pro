import { test, expect } from '@playwright/test';

// Quy định chốt công do Admin cài + "Báo sai lương" sau khi đã chốt công (03/12/2026).
test('Admin chỉnh hạn chốt công và báo sai lương', async ({ page }) => {
  await page.goto('/?audit=/admin/settings&as=admin');
  const box = page.getByTestId('payroll-rules');
  await expect(box).toContainText('Chốt công & báo sai lương');
  await expect(page.getByTestId('payroll-save')).toBeDisabled();
  await page.getByLabel('Ngày chốt công').fill('5');
  await page.getByLabel('Số ngày được báo sai lương').fill('45');
  await expect(box).toContainText('17:30 05/');
  await page.getByTestId('payroll-save').click();
  await expect(box).toContainText('Đã lưu');
  await page.getByLabel('Ngày chốt công').fill('40');
  await expect(box.getByRole('alert')).toContainText('1 đến 25');
});

test('NV báo sai lương cho kỳ đã chốt', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-03T10:00:00+07:00'));
  await page.goto('/?audit=/employee/feedback&as=employee');
  await expect(page.getByText('Đã chốt mà lương sai')).toBeVisible();
  await page.getByTestId('report-type-salary').click();
  const form = page.getByTestId('salary-report-form');
  await expect(form.getByLabel('Kỳ lương bị sai')).toContainText('Kỳ 10/2026');
  await form.getByLabel('Số giờ chênh').fill('8');
  await page.getByLabel('Ghi chú chi tiết').fill('Thiếu ca 6-14 ngày 14/10');
  await page.getByRole('button', { name: /Gửi Báo Cáo Bù Công/ }).click();
  await expect(page.getByText('Đã gửi báo cáo thành công')).toBeVisible();
  await expect(page.getByText('Báo sai lương kỳ 10/2026: Thiếu công / thiếu giờ').first()).toBeVisible();
});

test('SM thấy báo sai lương, duyệt không sửa ca', async ({ page }) => {
  await page.goto('/?audit=/admin/feedback&as=manager');
  await expect(page.getByTestId('fb-salary-fb-salary-1').first()).toContainText('chênh 8h');
  await expect(page.getByText('Xác nhận đúng → chuyển C&B điều chỉnh').first()).toBeVisible();
});
