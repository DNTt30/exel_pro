import { test, expect } from '@playwright/test';

// Bù công: NV phải ghi ca làm thực tế; SM thấy sẵn ca NV khai cạnh ca trên lịch (03/12/2026).
test('NV ghi ca thực tế khi tạo yêu cầu Bù công', async ({ page }) => {
  await page.goto('/?audit=/employee/feedback&as=employee');
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await page.getByLabel('Ngày bị lỗi / thiếu công').fill(today);
  const field = page.getByTestId('actual-shift');
  await expect(field).toContainText('Ca làm thực tế');

  await page.getByRole('button', { name: /Gửi/ }).first().click();
  await expect(page.getByText('Vui lòng chọn ca làm thực tế')).toBeVisible();

  await field.getByRole('button', { name: 'Giờ khác' }).click();
  await page.getByLabel('Giờ vào thực tế').fill('8');
  await page.getByLabel('Giờ ra thực tế').fill('16');
  await expect(field).toContainText('Ca 8-16 · 8 giờ');
  await page.getByRole('button', { name: /Gửi/ }).first().click();
  await expect(page.getByText('Đã gửi báo cáo thành công')).toBeVisible();
});

test('SM thấy ca NV khai và ca trên lịch, ô duyệt điền sẵn', async ({ page }) => {
  await page.goto('/?audit=/admin/feedback&as=manager');
  const compare = page.getByTestId('fb-shift-compare-fb-sample-1');
  await expect(compare).toContainText('Làm thực tế: 6-16 (10h)');
  await expect(compare).toContainText('Lịch:');
  await expect(page.locator('select').filter({ hasText: '6-16 (NV khai)' })).toHaveValue('6-16');
});

// Ảnh minh chứng: SM bấm "Xem ảnh" mở khung xem trong app (trước đây link data: bị trình duyệt chặn → trang trắng).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC', 'base64');

test('SM mở xem được ảnh minh chứng', async ({ page }) => {
  await page.goto('/?audit=/admin/feedback&as=manager');
  await page.getByTestId('evidence-open').first().click();
  const viewer = page.getByTestId('evidence-viewer');
  await expect(viewer).toBeVisible();
  await expect.poll(() => viewer.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

test('NV tải ảnh lên, gửi, rồi xem lại được trong lịch sử', async ({ page }) => {
  await page.goto('/?audit=/employee/feedback&as=employee');
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await page.getByLabel('Ngày bị lỗi / thiếu công').fill(today);
  await page.getByTestId('actual-shift').getByRole('button', { name: /Sáng/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'mc.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('Minh chứng')).toBeVisible();
  await page.getByRole('button', { name: /Gửi/ }).first().click();
  await expect(page.getByText('Đã gửi báo cáo thành công')).toBeVisible();
  await page.getByTestId('evidence-open').first().click();
  await expect.poll(() => page.getByTestId('evidence-viewer').locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
});
