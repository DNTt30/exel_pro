import { test, expect } from '@playwright/test';

// 02/12/2026: Lịch ca nhân viên mặc định mở TUẦN NÀY; chọn tuần bằng lịch tháng.
test('mặc định tuần này và chọn tuần bằng lịch tháng', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
  await page.goto('/?audit=/employee/schedule&as=employee');
  const picker = page.getByTestId('week-picker').first();
  await expect(picker).toContainText('Tuần này', { timeout: 20000 });
  await expect(picker).toContainText('19/10 – 25/10');

  await picker.click();
  const cal = page.getByTestId('week-picker-calendar');
  await expect(cal).toContainText('Tháng 10/2026');
  await expect(cal.getByRole('button', { name: /Tuần 19\/10 – 25\/10 \(tuần này\)/ })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `../artifacts/agent-playwright/${info.project.name}-week-picker.png` });
  await cal.getByRole('button', { name: /^Tuần 26\/10 – 01\/11/ }).click();
  await expect(cal).toHaveCount(0);
  await expect(picker).toContainText('Tuần sau');

  await picker.click();
  await page.getByRole('button', { name: 'Tháng sau', exact: true }).click();
  await expect(page.getByTestId('week-picker-calendar')).toContainText('Tháng 11/2026');
  await page.getByRole('button', { name: 'Về tuần này', exact: true }).click();
  await expect(picker).toContainText('Tuần này');
});

// Mọi trang có chọn tuần (SM Lịch ca, Dashboard, NV xem ca của tôi) dùng chung lịch tháng; bảng lịch không che popover.
for (const [path, as, prep] of [
  ['/admin/schedule', 'manager', null],
  ['/admin/dashboard', 'manager', 'Tuần (T2-CN)'],
  ['/employee/schedule?view=mine', 'employee', null],
]) {
  test(`lịch tháng chọn tuần: ${path}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
    await page.goto(`/?audit=${encodeURIComponent(path)}&as=${as}`);
    await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
    if (prep) await page.getByRole('button', { name: prep }).click();
    const picker = page.getByTestId('week-picker').first();
    await picker.scrollIntoViewIfNeeded();
    await picker.click();
    const cal = page.getByTestId('week-picker-calendar');
    await expect(cal).toBeVisible();
    const box = await cal.boundingBox();
    const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="week-picker-calendar"]'),
      { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 120) });
    expect(onTop, 'popover lịch bị nội dung khác che').toBe(true);
    await cal.getByRole('button', { name: /^Tuần 26\/10 – 01\/11/ }).click();
    await expect(picker).toContainText('Tuần sau');
  });
}

// Kỳ công tháng: Dashboard (chế độ Tháng mặc định) và Chấm công dùng lưới 12 tháng thay danh sách thả xuống.
for (const path of ['/admin/dashboard', '/admin/timesheet']) {
  test(`lưới chọn tháng: ${path}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
    await page.goto(`/?audit=${encodeURIComponent(path)}&as=admin`);
    await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
    await expect(page.locator('select[aria-label="Kỳ công Dashboard"]')).toHaveCount(0);
    const picker = page.getByTestId('month-picker').first();
    await expect(picker).toContainText('Tháng 10/2026');
    await picker.click();
    const grid = page.getByTestId('month-picker-grid');
    const box = await grid.boundingBox();
    const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="month-picker-grid"]'),
      { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(onTop, 'lưới tháng bị nội dung khác che').toBe(true);
    await grid.getByRole('button', { name: /^Tháng 8\/2026/ }).click();
    await expect(grid).toHaveCount(0);
    await expect(picker).toContainText('Tháng 08/2026');
    await expect(picker).toContainText('26/07 – 25/08');
  });
}
