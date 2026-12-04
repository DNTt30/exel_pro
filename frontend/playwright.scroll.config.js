// Kiểm tra vuốt lên/xuống bằng cảm ứng trên các thiết bị cảm ứng. Chạy: npm run test:scroll
import base from './playwright.uiux.config.js';
export default { ...base, testMatch: 'scroll-audit.pw.js', outputDir: '../artifacts/ui-ux/scroll-playwright' };
