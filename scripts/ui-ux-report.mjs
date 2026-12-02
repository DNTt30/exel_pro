// Gộp artifacts/ui-ux/results/*.json thành bảng tổng hợp Markdown cho agent ui-ux-tester.
// Chạy: node scripts/ui-ux-report.mjs   → in ra màn hình và ghi artifacts/ui-ux/summary.md
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'artifacts', 'ui-ux', 'results');
if (!existsSync(DIR)) { console.error('Chưa có kết quả. Chạy trước: cd frontend && npm run test:uiux'); process.exit(1); }

const rows = readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(DIR, f), 'utf8')));
const devices = [...new Set(rows.map(r => r.device))].sort();
const pages = [...new Set(rows.map(r => r.page))];
const block = r => r.pageErrors.length || r.crashed || r.horizontalOverflow || r.counts.tinyText || (r.offscreenControls || []).length || (r.squeezed || []).length;
const cell = r => {
  if (!r) return '—';
  if (block(r)) return `❌ ${[r.crashed && 'sập', r.pageErrors.length && 'lỗi JS', r.horizontalOverflow && 'tràn ngang', (r.offscreenControls || []).length && `${r.offscreenControls.length} nút ngoài màn hình`, (r.squeezed || []).length && 'bảng bị bóp', r.counts.tinyText && `${r.counts.tinyText} chữ<10px`].filter(Boolean).join(', ')}`;
  const warn = [r.touch && r.counts.smallTargets && `${r.counts.smallTargets} nút nhỏ`, r.counts.lowContrast && `${r.counts.lowContrast} tương phản thấp`, r.counts.noName && `${r.counts.noName} nút không tên`, r.counts.noLabel && `${r.counts.noLabel} ô thiếu nhãn`].filter(Boolean);
  return warn.length ? `⚠️ ${warn.join(', ')}` : '✅';
};

let md = `# Tổng hợp quét UI/UX (${new Date().toISOString().slice(0, 16).replace('T', ' ')})\n\n`;
md += `| Trang | ${devices.join(' | ')} |\n|---|${devices.map(() => '---').join('|')}|\n`;
for (const p of pages) {
  const title = rows.find(r => r.page === p)?.title || p;
  md += `| ${title} | ${devices.map(d => cell(rows.find(r => r.page === p && r.device === d))).join(' | ')} |\n`;
}
const tot = k => rows.reduce((s, r) => s + (r.counts[k] || 0), 0);
md += `\nTổng: ${rows.length} lượt trang×thiết bị · lỗi chặn ${rows.filter(block).length} · chữ 10–11px ${tot('smallText')} · nút nhỏ (cảm ứng) ${rows.filter(r => r.touch).reduce((s, r) => s + r.counts.smallTargets, 0)} · tương phản thấp ${tot('lowContrast')} · nút không tên ${tot('noName')} · ô thiếu nhãn ${tot('noLabel')}\n`;
md += `\nChi tiết từng lượt: artifacts/ui-ux/results/<thiết bị>__<trang>.json · Ảnh: artifacts/ui-ux/<thiết bị>/<trang>.png\n`;
writeFileSync(join(ROOT, 'artifacts', 'ui-ux', 'summary.md'), md);
console.log(md);
