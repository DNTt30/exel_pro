// Kiểm tra app mở được khi MẤT MẠNG trên bản build thật (có service worker). Chạy: npm run test:offline
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'offline-shell.pw.js', workers: 1, timeout: 90000,
  outputDir: '../artifacts/offline-playwright', reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4175', headless: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  webServer: { command: 'npm run build && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4175 --strictPort', url: 'http://127.0.0.1:4175/exel_pro/', reuseExistingServer: false, timeout: 180000 },
});
