import { test, expect } from '@playwright/test';

// Nhân viên vẫn xem được bảng lịch khi mất mạng (02/12/2026).
test('mất mạng: vẫn xem bảng lịch tuần đã lưu; tuần chưa lưu thì báo rõ, không hiện bảng trống', async ({ page, context }, info) => {
  await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
  await page.goto('/?audit=/employee/schedule&as=employee');
  const board = info.project.name === 'mobile' ? page.getByTestId('store-week-schedule') : page.locator('table.excel-table');
  await expect(board.getByText('Nhân viên mẫu Bình').first()).toBeVisible({ timeout: 20000 });

  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByText('Đang mất mạng:')).toBeVisible();
  await expect(board.getByText('Nhân viên mẫu Bình').first()).toBeVisible();
  await expect(board.getByText('6-14').first()).toBeVisible();

  // Sang tuần sau nữa (chưa từng tải về máy) → thông báo, không hiện bảng trống.
  await page.getByRole('button', { name: 'Tuần sau', exact: true }).first().click();
  await page.getByRole('button', { name: 'Tuần sau', exact: true }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'Tuần này chưa được lưu trên máy' })).toBeVisible();
  await page.getByRole('button', { name: 'Về tuần này', exact: true }).click();
  await expect(board.getByText('Nhân viên mẫu Bình').first()).toBeVisible();
  await page.screenshot({ path: `../artifacts/agent-playwright/${info.project.name}-offline-schedule.png` });
});
