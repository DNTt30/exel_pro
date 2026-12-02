import { test, expect } from '@playwright/test';

// Định biên ngay trên Lịch ca: thấy "cần mấy người", sửa bằng nút +/−, cảnh báo Thiếu người tính lại.
test('Admin sửa định biên ngay trên Lịch ca', async ({ page }) => {
  await page.goto('/?audit=/admin/schedule&as=admin&store=VN0470');
  const box = page.getByTestId('staffing-quick');
  await expect(box).toContainText('T2–T6: Sáng 2 · Chiều 2 · Đêm 1');
  const gapsT2 = page.getByTestId('hour-gaps-T2');
  await expect(gapsT2).toContainText('cần 2');

  await page.getByTestId('staffing-quick-open').click();
  const dialog = page.getByRole('dialog', { name: 'Mỗi ca cần mấy người?' });
  await expect(dialog).toBeVisible();
  for (const code of ['6-14', '14-22']) {
    await dialog.getByRole('button', { name: `Bớt 1 người ${code === '6-14' ? 'Sáng 6h–14h' : 'Chiều 14h–22h'} Ngày thường (T2–T6)` }).click();
    await expect(dialog.getByTestId(`staffing-weekday-${code}`)).toHaveText('1');
  }
  await dialog.getByTestId('staffing-quick-save').click();
  await expect(dialog).toBeHidden();
  await expect(box).toContainText('T2–T6: Sáng 1 · Chiều 1 · Đêm 1');
  await expect(page.locator('[data-testid=hour-gaps-T2]:has-text("cần 2")')).toHaveCount(0);
});

test('SM thấy định biên nhưng không có nút sửa', async ({ page }) => {
  await page.goto('/?audit=/admin/schedule&as=manager&store=VN0470');
  await expect(page.getByTestId('staffing-quick')).toContainText('T2–T6: Sáng 2');
  await expect(page.getByTestId('staffing-quick-open')).toHaveCount(0);
});
