// Cấu hình riêng cho agent kiểm tra UI/UX: mỗi trang × mỗi thiết bị.
// Chạy: npm run test:uiux   (tùy chọn lọc: UIUX_PAGES=/employee/home,/admin/schedule)
import { defineConfig } from '@playwright/test';

const touch = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: './e2e', testMatch: 'ui-ux-audit.pw.js', workers: 2, timeout: 60000,
  outputDir: '../artifacts/ui-ux/playwright',
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4174', headless: true, serviceWorkers: 'block', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh',
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) },
  projects: [
    { name: 'android-nho-360', use: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, ...touch } },
    { name: 'iphone-se-375', use: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, ...touch } },
    { name: 'iphone-14-390', use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, ...touch } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, ...touch } },
    { name: 'laptop-1366', use: { viewport: { width: 1366, height: 768 } } },
  ],
  webServer: { command: 'node node_modules/vite/bin/vite.js --mode agent-sandbox --host 127.0.0.1 --port 4174 --strictPort', url: 'http://127.0.0.1:4174', reuseExistingServer: true, timeout: 60000 },
});
