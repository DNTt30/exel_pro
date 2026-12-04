import { test, expect } from '@playwright/test';

// Trợ lý: hướng dẫn dùng app trả lời tại máy; khi AI không kết nối được vẫn có gợi ý bấm là trả lời ngay.
test('Trợ lý trả lời hướng dẫn tại máy và gợi ý khi AI lỗi', async ({ page }) => {
  await page.goto('/?audit=/employee/home&as=employee');
  await page.getByRole('button', { name: 'Trợ lý AI' }).click();
  await page.getByRole('button', { name: '📝 Cách đăng ký ca' }).click();
  await expect(page.getByText('Đăng ký ca rảnh:')).toBeVisible();
  const input = page.locator('form input[type=text]').last();
  await input.fill('Khi nào hủy sandwich?'); await input.press('Enter');
  const tips = page.getByTestId('ai-local-suggestions');
  await expect(tips).toBeVisible({ timeout: 20000 });
  await tips.getByRole('button', { name: 'Cách bù công / quên chấm công' }).click();
  await expect(page.getByText('Bù công (quên chấm công / thiếu công):')).toBeVisible();
});
