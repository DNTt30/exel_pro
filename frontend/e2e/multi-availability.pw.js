import { test, expect } from '@playwright/test';

// 02/12/2026: NV đăng ký rảnh nhiều ca trong 1 ngày (Lịch ca → Lịch của tôi, tuần sau).
test('nhân viên chọn rảnh 2 ca + tự nhập giờ', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-10-20T10:00:00+07:00'));
  await page.goto('/?audit=%2Femployee%2Fschedule%3Fview%3Dmine%26week%3D2026-10-26&as=employee');
  await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
  const day = page.getByTestId('availability-T3');
  await day.scrollIntoViewIfNeeded();
  await day.getByRole('button', { name: 'Xóa ngày này' }).click();
  await expect(day.getByRole('button', { name: /Sáng/ })).toHaveAttribute('aria-pressed', 'false');
  await day.getByRole('button', { name: /Sáng/ }).click();
  await day.getByRole('button', { name: /Chiều/ }).click();
  await expect(day.getByRole('button', { name: /Sáng/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(day.getByRole('button', { name: /Chiều/ })).toHaveAttribute('aria-pressed', 'true');
  await day.getByText('Ca khác / tự nhập giờ').click();
  await day.getByLabel('Tự nhập giờ rảnh T3').fill('9-17');
  await day.getByRole('button', { name: 'Thêm' }).click();
  await expect(day.getByRole('button', { name: 'Bỏ ca 9-17' })).toBeVisible();
  await expect(page.getByText('Rảnh 3 ca · chờ SM xếp 1 ca')).toBeVisible();
  await day.screenshot({ path: `../artifacts/agent-playwright/${info.project.name}-multi-availability.png` });
});

test('SM thấy NV rảnh 2 ca và chốt 1 ca', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-20T10:00:00+07:00'));
  await page.goto('/?audit=%2Fadmin%2Fschedule&as=manager');
  await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
  await page.getByRole('button', { name: 'Tuần sau', exact: true }).first().click();
  const cell = page.getByRole('button', { name: /^Ca Nhân viên mẫu An T3: 6-14 · 14-22 \(đăng ký chưa chốt\)/ });
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await expect(page.getByText('Nhân viên rảnh 2 ca — chọn 1 ca để chốt:')).toBeVisible();
  await page.getByRole('button', { name: '✓ Chốt 14-22' }).click();
  await expect(page.getByRole('button', { name: /^Ca Nhân viên mẫu An T3: 14-22$/ })).toBeVisible();
});
