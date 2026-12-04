import { test, expect } from '@playwright/test';

// SM có danh sách SP cần kiểm (Excel / Zalo / file CSV quét) → giao NV kèm danh sách; bảng có sẵn SP, hạn để trống.
test('SM giao kiểm date kèm danh sách dán từ Excel', async ({ page }) => {
  await page.goto('/?audit=/admin/shelves&as=manager');
  const form = page.locator('#shelf-assign-form');
  await form.locator('input[type="checkbox"]').first().check();
  await form.getByPlaceholder('Kệ mát trái, quầy A1...').fill('Kiểm date hàng mới');
  await form.locator('input[type="date"]').fill('2026-12-05');
  await form.getByText('4. Danh sách sản phẩm cần kiểm').click();
  await form.getByLabel('Danh sách sản phẩm cần kiểm').fill('Mã\tTên\n8934673222228\tBánh Kinh Đô\n8934673123456\n8930000999995\n8934673222228');
  await expect(page.getByTestId('check-list-count')).toContainText('3 sản phẩm');
  await form.getByRole('button', { name: 'Giao nhiệm vụ' }).click();

  await expect(page.getByText('Đã giao "Kiểm date hàng mới" kèm 3 sản phẩm cần kiểm.')).toBeVisible();
  const panel = page.locator('#shelf-editor-panel');
  await expect(panel).toContainText('Bảng date · Kiểm date hàng mới');
  await expect(page.getByTestId('missing-expiry')).toHaveText('Còn 3 sản phẩm chưa nhập hạn');
  const rows = panel.locator('table tbody tr:has(input)');
  await expect(rows.filter({ has: page.locator('input[value="Bánh Kinh Đô"]') })).toHaveCount(1);
  await expect(rows.filter({ has: page.locator('input[value="SP 999995"]') })).toHaveCount(1);
  await expect(form.getByLabel('Danh sách sản phẩm cần kiểm')).toHaveValue(''); // giao xong thì xóa danh sách trong form
});

test('SM tải file CSV quét từ app Barcode Scanners làm danh sách', async ({ page }) => {
  await page.goto('/?audit=/admin/shelves&as=manager');
  const form = page.locator('#shelf-assign-form');
  await form.getByText('4. Danh sách sản phẩm cần kiểm').click();
  const csv = '"BarcodeScanners History","6/10/26, 11:19"\n""\n"Symbology","Code","Timestamp","Date"\n"UPC-EAN-EAN 13","4711931037008","1791260354.473268","6/10/26, 11:19"\n"QR","https://x.vn","1791259675.909330","6/10/26, 11:07"\n"UPC-EAN-UPC A","031146215690","1791259750.341751","6/10/26, 11:09"\n""\n"Cognex Corporation"';
  await page.getByTestId('check-list-file').setInputFiles({ name: 'BarcodeScannersHistory_-1.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByTestId('check-list-count')).toContainText('2 sản phẩm');
  await expect(form.getByText('Đã đọc: BarcodeScannersHistory_-1.csv')).toBeVisible();
});
