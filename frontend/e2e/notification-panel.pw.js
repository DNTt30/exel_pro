import { test, expect } from '@playwright/test';

// Bảng thông báo phải nổi trên mọi nội dung trang (bảng lịch có cột/tiêu đề dính) — lỗi báo 02/12/2026.
for (const [path, as] of [['/admin/schedule', 'manager'], ['/employee/schedule', 'employee'], ['/admin/timesheet', 'manager']]) {
  test(`chuông thông báo hiện trên cùng: ${path}`, async ({ page }) => {
    await page.goto(`/?audit=${encodeURIComponent(path)}&as=${as}`);
    await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
    await page.getByRole('button', { name: /^Thông báo/ }).click();
    const panel = page.getByText('Thông Báo Hệ Thống').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    // Điểm giữa và 4 góc trong bảng thông báo phải thuộc chính bảng thông báo, không bị phần tử khác che.
    const pts = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.9], [0.9, 0.9]].map(([fx, fy]) => [box.x + box.width * fx, box.y + box.height * fy]);
    const covered = await panel.evaluate((el, points) => points.filter(([x, y]) => !el.contains(document.elementFromPoint(x, y))).length, pts);
    expect(covered).toBe(0);
  });
}
