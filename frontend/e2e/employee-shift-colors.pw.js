import { test, expect } from '@playwright/test';

// Bên nhân viên ca đã chốt có NỀN màu ca giống bảng SM (04/12/2026: người dùng báo "màu các ca bên NV không có").
test('NV: bảng Toàn cửa hàng + Tóm tắt tuần có nền màu ca', async ({ page }, info) => {
  await page.goto('/?audit=/employee/schedule&as=employee');
  const cells = page.locator('[data-testid="store-shift-cell"]:not(.border-dashed)'); // ca đã chốt
  for (let i = 0; i < 6 && !(await cells.filter({ hasText: /^22-6$/ }).count()); i++) {
    await page.getByRole('button', { name: /Tuần trước/ }).first().click();
  }
  const bg = async text => cells.filter({ hasText: new RegExp(`^${text}$`) }).first().evaluate(el => getComputedStyle(el).backgroundColor);
  expect(await bg('6-14')).toBe('rgb(4, 120, 87)');
  expect(await bg('14-22')).toBe('rgb(37, 99, 235)');
  expect(await bg('22-6')).toBe('rgb(190, 18, 60)');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/empcolor-store-${info.project.name}.png` });
  await page.getByText('Lịch của tôi').first().click();
  // NV mẫu "An" chỉ có ca đăng ký CHƯA chốt → Tóm tắt tuần không tô màu (giống bảng SM: chưa chốt = nền trắng).
  await expect(page.getByText('Tóm tắt tuần: đổi ca & hỗ trợ')).toBeVisible();
  await expect(page.getByTestId('week-strip-shift')).toHaveCount(0);
  if (process.env.SHOT) { await page.getByText('Tóm tắt tuần').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT}/empcolor-mine-${info.project.name}.png` }); }
});
