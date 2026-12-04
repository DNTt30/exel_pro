import { test, expect } from '@playwright/test';

// Tên người dùng trên header là nút menu tài khoản (04/12/2026): chỉ Hồ sơ / Đổi mật khẩu / Đăng xuất.
for (const as of ['employee', 'manager']) {
  test(`Bấm tên → menu tài khoản (${as})`, async ({ page }) => {
    await page.goto(`/?audit=${as === 'employee' ? '/employee/home' : '/admin/dashboard'}&as=${as}`);
    await page.getByTestId('user-quick-open').click();
    const menu = page.getByTestId('user-quick-menu');
    await expect(menu.getByRole('menuitem')).toHaveText([/Hồ sơ của tôi/, /Đổi mật khẩu/, /Đăng xuất/]);
    const box = await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await page.getByTestId('user-quick-open').click();
    await menu.getByRole('menuitem', { name: 'Đổi mật khẩu' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('user-quick-open').click();
    await menu.getByRole('menuitem', { name: 'Hồ sơ của tôi' }).click();
    await expect(page).toHaveURL(/./);
    await expect(menu).toHaveCount(0);
  });
}
