// Quét UI/UX tự động cho agent `ui-ux-tester` (.claude/agents/ui-ux-tester.md).
// Mỗi trang × mỗi thiết bị (playwright.uiux.config.js): ghi số đo vào artifacts/ui-ux/results/*.json + ảnh chụp.
// Chỉ FAIL với lỗi chặn (trang sập, lỗi JS, tràn ngang, chữ < 10px); còn lại là "phát hiện" để agent đánh giá.
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PAGES } from './uiux-pages.js';
export { PAGES };

// Chuẩn hóa: Git Bash trên Windows tự đổi "/employee/home" thành "C:/Program Files/Git/employee/home".
const only = (process.env.UIUX_PAGES || '').split(',').map(s => s.trim()).filter(Boolean)
  .map(s => { const m = s.replace(/\\/g, '/').match(/\/?(employee|admin|login)(\/[\w-]+)?$/); return m ? `/${m[1]}${m[2] || ''}` : s; });
const OUT = join(process.cwd(), '..', 'artifacts', 'ui-ux');

// Chạy trong trình duyệt: đo các tiêu chí dễ dùng cho người ít dùng công nghệ.
function measure({ touch }) {
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
  const label = el => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
  const sel = el => { const id = el.id ? `#${el.id}` : ''; const tid = el.dataset?.testid ? `[data-testid=${el.dataset.testid}]` : ''; return `${el.tagName.toLowerCase()}${id}${tid}`; };
  // Chuyển mọi định dạng màu (kể cả oklch của Tailwind v4) sang RGBA qua canvas.
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const parse = c => { if (!c || c === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }; cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data; return { r, g, b, a: a / 255 }; };
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = el => { for (let n = el; n; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c.a >= 0.95) return c; if (c && c.a > 0.05) return null; } return { r: 255, g: 255, b: 255, a: 1 }; }; // nền bán trong suốt/ảnh nền: không đo được chắc chắn -> bỏ qua

  const textEls = [...document.querySelectorAll('body *')].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && vis(el));
  const tinyText = [], smallText = [], lowContrast = [];
  for (const el of textEls) {
    const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize);
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').slice(0, 50);
    if (fs < 10) tinyText.push({ fs, text, sel: sel(el) });
    else if (fs < 12) smallText.push({ fs, text, sel: sel(el) });
    const fg = parse(cs.color); const bg = bgOf(el);
    if (fg && bg && fg.a > 0.5) {
      const [L1, L2] = [lum(fg), lum(bg)].sort((a, b) => b - a); const ratio = (L1 + 0.05) / (L2 + 0.05);
      const large = fs >= 18.66 || (fs >= 14 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) lowContrast.push({ ratio: Math.round(ratio * 100) / 100, fs, text, sel: sel(el) });
    }
  }
  const controls = [...document.querySelectorAll('button, a[href], [role=button], input:not([type=hidden]), select, textarea, summary')].filter(vis);
  const smallTargets = [], noName = [], noLabel = [];
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    const inlineLink = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
    if (touch && !inlineLink && !['checkbox', 'radio'].includes(el.type) && (r.height < 40 || r.width < 40)) smallTargets.push({ w: Math.round(r.width), h: Math.round(r.height), name: label(el), sel: sel(el) });
    if (['BUTTON', 'A'].includes(el.tagName) || el.getAttribute('role') === 'button') {
      const name = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('aria-labelledby') || '').trim();
      if (!name) noName.push({ sel: sel(el), html: el.outerHTML.slice(0, 120) });
    }
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
      const has = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
      if (!has) noLabel.push({ sel: sel(el), placeholder: el.getAttribute('placeholder') || '' });
    }
  }
  const offscreenControls = controls.filter(el => { const r = el.getBoundingClientRect(); return r.left >= innerWidth - 1 || r.right > innerWidth + 1 || r.right <= 0; })
    .filter(el => !el.closest('aside, [role=dialog], [aria-hidden=true]') && !el.closest('[class*=overflow-x-auto], [class*=overflow-auto]'))
    .slice(0, 8).map(el => ({ name: label(el), sel: sel(el), left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) }));
  // Bảng/danh sách bị bóp trong khung cuộn quá thấp (người dùng tưởng là trống).
  const squeezed = [...document.querySelectorAll('main *')].filter(el => {
    const cs = getComputedStyle(el); if (!/(auto|scroll)/.test(cs.overflowY) || !vis(el)) return false;
    return el.clientHeight < 180 && el.scrollHeight > el.clientHeight + 40 && el.querySelector('table, [role=table], ul, ol');
  }).slice(0, 5).map(el => ({ sel: sel(el), h: el.clientHeight, contentH: el.scrollHeight }));
  const imgsNoAlt = [...document.querySelectorAll('img:not([alt])')].filter(vis).map(sel);
  const doc = document.documentElement;
  const overflowEls = doc.scrollWidth > innerWidth + 1
    ? [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 && vis(el); }).slice(0, 5).map(el => ({ sel: sel(el), right: Math.round(el.getBoundingClientRect().right) }))
    : [];
  const visibleTexts = textEls.length;
  return {
    viewport: { w: innerWidth, h: innerHeight }, scrollWidth: doc.scrollWidth,
    horizontalOverflow: doc.scrollWidth > innerWidth + 1, overflowEls, offscreenControls, squeezed,
    crashed: /Đã có lỗi hiển thị giao diện/.test(document.body.innerText),
    headings: [...document.querySelectorAll('h1')].filter(vis).map(h => h.innerText.trim().slice(0, 60)),
    counts: { visibleTexts, controls: controls.length, tinyText: tinyText.length, smallText: smallText.length, lowContrast: lowContrast.length, smallTargets: smallTargets.length, noName: noName.length, noLabel: noLabel.length, imgsNoAlt: imgsNoAlt.length },
    samples: { tinyText: tinyText.slice(0, 8), smallText: smallText.slice(0, 8), lowContrast: lowContrast.slice(0, 8), smallTargets: smallTargets.slice(0, 12), noName: noName.slice(0, 6), noLabel: noLabel.slice(0, 6), imgsNoAlt: imgsNoAlt.slice(0, 6) },
    pageHeight: doc.scrollHeight,
  };
}

for (const [path, as, title] of PAGES) {
  if (only.length && !only.includes(path)) continue;
  test(`${title} (${path})`, async ({ page }, info) => {
    const errors = [], consoleErrors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
    await page.clock.setFixedTime(new Date('2026-10-22T10:00:00+07:00'));
    await page.goto(`/?audit=${encodeURIComponent(path)}&as=${as}`);
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByText('Đang tải màn hình thử…')).toHaveCount(0, { timeout: 20000 });
    await page.waitForTimeout(400);

    const touch = Boolean(info.project.use.hasTouch);
    const m = await page.evaluate(measure, { touch });
    const slug = path.replace(/^\//, '').replace(/\//g, '_');
    const dir = join(OUT, info.project.name); mkdirSync(dir, { recursive: true }); mkdirSync(join(OUT, 'results'), { recursive: true });
    const shot = join(dir, `${slug}.png`);
    await page.screenshot({ path: shot }); // màn hình đầu tiên người dùng thấy
    // Ảnh toàn trang: nội dung cuộn trong <main>, nên kéo cao viewport cho bằng nội dung rồi chụp.
    const vp = page.viewportSize();
    const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('main, [class*=overflow-y-auto], [class*=overflow-auto]')].map(el => el.scrollHeight - el.clientHeight)));
    await page.setViewportSize({ width: vp.width, height: Math.min(vp.height + extra, 12000) });
    await page.waitForTimeout(200);
    const fullShot = join(dir, `${slug}.full.png`);
    await page.screenshot({ path: fullShot });
    await page.setViewportSize(vp);
    const result = { page: path, title, role: as, device: info.project.name, touch, screenshot: shot, fullScreenshot: fullShot, pageErrors: errors, consoleErrors: consoleErrors.slice(0, 10), ...m };
    writeFileSync(join(OUT, 'results', `${info.project.name}__${slug}.json`), JSON.stringify(result, null, 2));

    expect.soft(errors, 'Lỗi JavaScript trên trang').toEqual([]);
    expect.soft(m.crashed, 'Trang hiện màn hình lỗi').toBe(false);
    expect.soft(m.horizontalOverflow, `Tràn ngang: ${JSON.stringify(m.overflowEls)}`).toBe(false);
    expect.soft(m.offscreenControls, `Nút/ô bị đẩy ra ngoài màn hình: ${JSON.stringify(m.offscreenControls)}`).toEqual([]);
    expect.soft(m.squeezed, `Bảng bị bóp trong khung cuộn quá thấp: ${JSON.stringify(m.squeezed)}`).toEqual([]);
    expect.soft(m.counts.tinyText, `Chữ < 10px: ${JSON.stringify(m.samples.tinyText)}`).toBe(0);
  });
}
