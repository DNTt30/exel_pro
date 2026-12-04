// Kiểm tra thao tác VUỐT lên/xuống bằng cảm ứng (chuỗi touchStart/touchMove/touchEnd qua CDP) trên từng trang × thiết bị cảm ứng.
// Ghi kết quả: artifacts/ui-ux/scroll/<thiết bị>__<trang>.json. Chạy: npm run test:scroll
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGES } from './uiux-pages.js';

const OUT = join(process.cwd(), '..', 'artifacts', 'ui-ux', 'scroll');
const only = (process.env.UIUX_PAGES || '').split(',').map(s => s.trim()).filter(Boolean)
  .map(s => { const m = s.replace(/\\/g, '/').match(/\/?(employee|admin|login)(\/[\w-]+)?$/); return m ? `/${m[1]}${m[2] || ''}` : s; });

// Trạng thái cuộn của trang: khung cuộn chính (<main> hoặc document) + mọi khung cuộn con đang hiện.
const snapshot = () => {
  const main = document.querySelector('main') && getComputedStyle(document.querySelector('main')).overflowY.match(/auto|scroll/)
    ? document.querySelector('main') : document.scrollingElement;
  const inner = [...document.querySelectorAll('body *')].filter(el => el !== main && /(auto|scroll)/.test(getComputedStyle(el).overflowY)
    && el.scrollHeight > el.clientHeight + 4 && el.getBoundingClientRect().height > 0);
  return {
    top: main.scrollTop, max: main.scrollHeight - main.clientHeight, winX: window.scrollX, docX: document.scrollingElement.scrollLeft,
    winY: window.scrollY,
    inner: inner.map(el => ({ tag: el.tagName.toLowerCase() + (el.dataset?.testid ? `[${el.dataset.testid}]` : el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''),
      top: el.scrollTop, max: el.scrollHeight - el.clientHeight, h: Math.round(el.clientHeight) })),
  };
};

for (const [path, as, title] of PAGES) {
  if (only.length && !only.includes(path)) continue;
  test(`Vuốt: ${title} (${path})`, async ({ page }, info) => {
    test.skip(!info.project.use.hasTouch, 'Chỉ kiểm tra trên thiết bị cảm ứng');
    await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
    await page.goto(`/?audit=${encodeURIComponent(path)}&as=${as}`);
    await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    // Chờ chiều cao nội dung ổn định (trang tải dữ liệu/lazy component xong) rồi mới vuốt.
    await page.waitForFunction(() => {
      const m = document.querySelector('main'); const h = m ? m.scrollHeight : 0;
      const ok = window.__lastH === h; window.__lastH = h; return ok && h > 0;
    }, null, { polling: 300, timeout: 10000 }).catch(() => {});
    const cdp = await page.context().newCDPSession(page);
    const { width, height } = page.viewportSize();
    // Vuốt bằng chuỗi điểm chạm thật (chạm → kéo 12 bước → nhả). synthesizeScrollGesture không chạy ở chế độ headless.
    const swipe = async (dy) => {
      const x = Math.round(width / 2), y1 = Math.round(height * (dy < 0 ? 0.7 : 0.3));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y1 }] });
      for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y1 + dy * i / 12 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    const start = await page.evaluate(snapshot);
    const steps = [];
    let prev = start, stuck = 0;
    for (let i = 0; i < 25 && prev.top < prev.max - 2; i++) {
      await swipe(-Math.round(height * 0.45));
      await page.waitForTimeout(450);
      const now = await page.evaluate(snapshot);
      steps.push(Math.round(now.top));
      stuck = now.top <= prev.top + 1 ? stuck + 1 : 0;
      prev = now;
      if (stuck >= 4) break; // vuốt 4 lần liên tiếp mà trang không xuống = bị kẹt
    }
    const bottom = prev;
    for (let i = 0; i < 25 && prev.top > 2; i++) {
      await swipe(Math.round(height * 0.45));
      await page.waitForTimeout(450);
      prev = await page.evaluate(snapshot);
    }
    const back = prev;
    // Khung con "nuốt" thao tác vuốt: khung cuộn bên trong đã cuộn trong khi trang chính chưa tới cuối.
    const trappedBy = bottom.inner.filter(el => el.top > 2).map(el => el.tag);
    const result = {
      page: path, title, device: info.project.name, scrollable: start.max > 2, startMax: Math.round(start.max),
      reachedBottom: bottom.top >= bottom.max - 2, reachedTop: back.top <= 2, steps,
      horizontalShift: Math.max(bottom.winX, bottom.docX, back.winX, back.docX) > 1,
      windowScrolled: bottom.winY > 1, // cả <main> và cửa sổ đều cuộn = cuộn lồng hai tầng
      innerScrollers: bottom.inner, trappedBy,
    };
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${info.project.name}__${path.replace(/^\//, '').replace(/\//g, '_')}.json`), JSON.stringify(result, null, 2));

    expect.soft(result.reachedBottom, `Không vuốt được tới cuối trang: ${JSON.stringify({ steps, max: bottom.max, inner: bottom.inner })}`).toBe(true);
    expect.soft(result.reachedTop, 'Không vuốt được về đầu trang').toBe(true);
    expect.soft(result.horizontalShift, 'Trang bị lệch ngang khi vuốt dọc').toBe(false);
  });
}
