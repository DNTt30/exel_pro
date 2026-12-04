import { test, expect } from '@playwright/test';

// Nhập nhanh bảng date theo MÃ SP (6 số cuối): gõ mã → SL → Enter; HSD giữ lại; mã cũ tự hiện tên;
// 1 mã nhiều date → mỗi hạn 1 dòng; trùng mã + hạn → cộng SL; bảng báo dòng trùng và gộp; dán cả danh sách.
test('NV nhập nhanh bằng 6 số cuối của mã và dán danh sách', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  await page.getByRole('button', { name: 'Mở bảng' }).first().click();
  const bar = page.getByTestId('shelf-quick-add');
  const code = page.getByLabel('Mã sản phẩm nhập nhanh');
  const qty = page.getByLabel('Số lượng nhập nhanh');

  await page.getByLabel('Hạn sử dụng nhập nhanh').fill('1512');

  // Mã đã có (sữa chua …123456, hạn 20/12): hạn 15/12 khác → dòng mới ngay dưới, SL riêng.
  await code.fill('123456');
  await expect(page.getByTestId('quick-add-match')).toContainText('Sữa chua Vinamilk');
  await expect(page.getByTestId('quick-add-match')).toContainText('thành dòng mới');
  await expect(qty).toBeFocused();
  await qty.fill('6'); await qty.press('Enter');
  await expect(page.getByTestId('quick-add-last')).toContainText('Mã này giờ có 2 hạn');
  await expect(page.getByTestId('quick-add-last')).toContainText('HSD 15/12/');
  await expect(code).toBeFocused();

  // Mã mới, không gõ tên → "SP 654321"
  await code.fill('8934673654321'); await qty.fill('5'); await qty.press('Enter');
  // Nhập lại đúng mã đó cùng HSD → cộng SL thành 8
  await code.fill('654321'); await qty.fill('3'); await qty.press('Enter');
  await expect(page.getByTestId('quick-add-last')).toContainText('cộng số lượng');

  await bar.getByText('Dán cả danh sách').click();
  await page.getByLabel('Dán danh sách sản phẩm').fill('777888, Kẹo cao su, 10, 20/12\n999000\t6\t2112');
  await page.getByTestId('quick-paste-add').click();

  const rows = await page.locator('table tbody tr:has(input)').evaluateAll(trs => trs.map(tr => [...tr.querySelectorAll('input')].slice(0, 5).map(i => i.value)));
  expect(rows.map(r => r.slice(0, 4).map((v, i) => (i === 3 ? v.slice(5) : v)))).toEqual([
    ['Sữa chua Vinamilk', '8934673123456', '4', '12-20'],
    ['Sữa chua Vinamilk', '8934673123456', '6', '12-15'],
    ['SP 654321', '8934673654321', '8', '12-15'],
    ['Kẹo cao su', '777888', '10', '12-20'],
    ['SP 999000', '999000', '6', '12-21'],
  ]);
  await expect(page.locator('table tbody tr:has(input)').first()).toContainText('…123456 · 2 hạn');

  // Gõ tay trùng mã + hạn trong bảng → báo vàng, bấm gộp
  await expect(page.getByTestId('dup-warning')).toHaveCount(0);
  const r5 = page.locator('table tbody tr:has(input)').nth(4).locator('input');
  await r5.nth(1).fill('777888');
  await r5.nth(3).fill('2026-12-20');
  await expect(page.getByTestId('dup-warning')).toContainText('2 dòng trùng');
  await expect(page.getByTestId('name-conflict')).toHaveCount(0); // tên tạm "SP 999000" không tính là khác tên
  await page.getByTestId('dup-merge').click();
  await expect(page.getByTestId('dup-warning')).toHaveCount(0);
  await expect(page.locator('table tbody tr:has(input)')).toHaveCount(4);
  await page.getByRole('button', { name: /Lưu bảng/ }).click();
});
