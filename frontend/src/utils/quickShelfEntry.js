// Nhập nhanh bảng date (03/12/2026): NV phải bấm "+ Dòng" rồi điền từng ô cho mỗi SP → 10 SP = 10 lần.
// Thanh nhập nhanh: tên (gợi ý SP cũ) → SL → HSD gõ tắt "1512" / "15/12" → Enter; HSD giữ lại cho SP sau.
// Dán nhiều dòng: mỗi dòng 1 SP "Mã, SL, HSD" (thứ tự tùy ý).
// Quyết định người dùng 03/12/2026: MÃ SP là chính, phân biệt SP bằng 6 SỐ CUỐI của mã.

const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const valid = (y, m, d) => {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

/**
 * Đọc HSD gõ tắt: "15/12", "15-12-26", "15.12.2026", "1512", "151226", "15122026", "2026-12-15".
 * Thiếu năm: lấy năm nay, nếu ngày đó đã qua hơn 60 ngày thì hiểu là năm sau. Trả ISO hoặc null.
 */
export function parseQuickDate(text, today = new Date()) {
  const s = String(text || '').trim();
  if (!s) return null;
  let d; let m; let y;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) [, y, m, d] = match.map(Number);
  else if ((match = s.match(/^(\d{1,2})[/.\-\s](\d{1,2})(?:[/.\-\s](\d{2}|\d{4}))?$/))) [, d, m, y] = match.map(v => (v === undefined ? undefined : Number(v)));
  else if (/^\d{4}$/.test(s)) { d = Number(s.slice(0, 2)); m = Number(s.slice(2, 4)); }
  else if (/^\d{6}$/.test(s)) { d = Number(s.slice(0, 2)); m = Number(s.slice(2, 4)); y = Number(s.slice(4)); }
  else if (/^\d{8}$/.test(s)) { d = Number(s.slice(0, 2)); m = Number(s.slice(2, 4)); y = Number(s.slice(4)); }
  else return null;
  if (y !== undefined && y < 100) y += 2000;
  if (y === undefined) {
    y = today.getFullYear();
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (valid(y, m, d) && (t0 - new Date(y, m - 1, d)) / 86400000 > 60) y += 1;
  }
  return valid(y, m, d) ? iso(y, m, d) : null;
}

/** Ngày sau hôm nay n ngày, dạng ISO. */
export function addDaysIso(n, today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** 6 số cuối của mã SP (bỏ ký tự không phải số). '' nếu không có số. */
export const codeKey = code => String(code || '').replace(/\D/g, '').slice(-6);

/** Danh mục SP đã từng nhập: [{ key (6 số cuối), sku, name }], mới nhất trước, bỏ trùng theo 6 số cuối. */
export function productCatalog(items = []) {
  const seen = new Map();
  [...items].reverse().forEach(it => {
    const key = codeKey(it?.sku);
    const name = String(it?.productName || '').trim();
    if (!key || seen.has(key)) return;
    seen.set(key, { key, sku: String(it.sku).trim(), name });
  });
  return [...seen.values()];
}

/** Tìm SP theo mã (khớp 6 số cuối). */
export const findByCode = (catalog, code) => {
  const key = codeKey(code);
  return key.length === 6 ? catalog.find(c => c.key === key) || null : null;
};

/**
 * Thêm 1 SP vào bảng. Quyết định 03/12/2026: 1 mã có thể nhiều date → MỖI HẠN 1 DÒNG (giữ SL riêng từng hạn).
 * Trùng mã + trùng HSD → cộng SL vào dòng đó ('qty'). Cùng mã, hạn mới → dòng mới đặt ngay sau các dòng cùng mã ('newDate').
 * Trả { rows, merged, dates } (dates = số hạn của mã đó sau khi thêm).
 */
export function addOrMerge(rows, item) {
  const key = codeKey(item.sku);
  const exp = item.expiryDate || '';
  const datesOf = list => new Set(list.filter(r => codeKey(r.sku) === key).map(r => r.expiryDate || '')).size;
  if (!key) { const next = appendRows(rows, [item]); return { rows: next, merged: null, dates: 1 }; }
  const idx = rows.findIndex(r => codeKey(r.sku) === key && (r.expiryDate || '') === exp);
  if (idx >= 0) {
    const qty = String((Number(rows[idx].qty) || 0) + (Number(item.qty) || 0));
    const next = rows.map((x, i) => (i === idx ? { ...x, qty } : x));
    return { rows: next, merged: 'qty', dates: datesOf(next) };
  }
  const base = rows.filter(r => !isBlankRow(r));
  let lastSame = -1;
  base.forEach((r, i) => { if (codeKey(r.sku) === key) lastSame = i; });
  if (lastSame < 0) { const next = [...base, item]; return { rows: next, merged: null, dates: 1 }; }
  const next = [...base.slice(0, lastSame + 1), item, ...base.slice(lastSame + 1)];
  return { rows: next, merged: 'newDate', dates: datesOf(next) };
}

/**
 * Kiểm tra trùng mã trong bảng (theo 6 số cuối):
 * - dupRows: chỉ số các dòng trùng cả mã lẫn HSD 1 (nên gộp, cộng SL);
 * - nameConflicts: mã có nhiều tên khác nhau (có thể gõ nhầm mã);
 * - multiDate: Map mã → số hạn khác nhau (bình thường, chỉ để hiển thị).
 */
export function checkDuplicates(rows = []) {
  const groups = new Map();
  rows.forEach((r, i) => {
    const key = codeKey(r.sku);
    if (key.length !== 6) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const dupRows = new Set();
  const nameConflicts = [];
  const multiDate = new Map();
  groups.forEach((idxs, key) => {
    const byDate = new Map();
    idxs.forEach(i => { const d = rows[i].expiryDate || ''; byDate.set(d, [...(byDate.get(d) || []), i]); });
    byDate.forEach(list => { if (list.length > 1) list.forEach(i => dupRows.add(i)); });
    if (byDate.size > 1) multiDate.set(key, byDate.size);
    const real = idxs.map(i => String(rows[i].productName || '').trim()).filter(n => n && !/^sp \d{6}$/i.test(n));
    const names = [...new Map(real.map(n => [n.toLowerCase(), n])).values()];
    if (names.length > 1) nameConflicts.push({ key, names });
  });
  return { dupRows, nameConflicts, multiDate };
}

/** Gộp các dòng trùng mã + trùng HSD 1: giữ dòng đầu, cộng SL. */
export function mergeDuplicateRows(rows = []) {
  const out = [];
  rows.forEach(r => {
    const key = codeKey(r.sku);
    const hit = key.length === 6 ? out.findIndex(x => codeKey(x.sku) === key && (x.expiryDate || '') === (r.expiryDate || '')) : -1;
    if (hit < 0) { out.push(r); return; }
    const x = out[hit];
    out[hit] = { ...x, qty: String((Number(x.qty) || 0) + (Number(r.qty) || 0)), expiryDate2: x.expiryDate2 || r.expiryDate2 || '' };
  });
  return out;
}

/**
 * Dán nhiều dòng: mỗi dòng "Mã, SL, HSD" hoặc "Mã Tên SL HSD" (dấu phẩy, chấm phẩy, tab, " - " hoặc khoảng trắng).
 * Ô ngày → HSD, ô toàn số ≥ 6 chữ số → mã SP, số nhỏ → SL, còn lại ghép thành tên.
 * Trả [{ sku, productName, qty, expiryDate }] và danh sách dòng lỗi.
 */
export function parsePastedItems(text, today = new Date()) {
  const items = [];
  const errors = [];
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    const raw = line.trim();
    if (!raw) return;
    const hasSep = /\t|;|,|\s-\s|\|/.test(raw);
    // Có dấu phân cách: mỗi ô 1 thông tin. Không có (vd "Sữa chua 12 15/12"): tách theo khoảng trắng,
    // số nguyên CUỐI CÙNG là SL (tên SP có thể chứa số như "Mì 3 Miền").
    const parts = (hasSep ? raw.split(/\t|;|,|\s+-\s+|\|/) : raw.split(/\s+/)).map(p => p.trim()).filter(Boolean);
    // Ưu tiên ô có dấu "/ . -" là HSD; nếu không có thì (khi có dấu phân cách) thử ô 4 chữ số như "1512" (6 chữ số trở lên là mã SP, không phải ngày).
    let dateIdx = parts.findIndex(p => /[/.-]/.test(p) && parseQuickDate(p, today));
    if (dateIdx < 0 && hasSep) dateIdx = parts.findIndex(p => /^\d{4}$/.test(p) && parseQuickDate(p, today));
    const expiryDate = dateIdx >= 0 ? parseQuickDate(parts[dateIdx], today) : '';
    let qty = '';
    const rest = parts.filter((_, i) => i !== dateIdx);
    // Mã SP: ô toàn số từ 6 chữ số trở lên (mã vạch hoặc 6 số cuối).
    const codeIdx = rest.findIndex(p => /^\d{6,14}$/.test(p));
    const sku = codeIdx >= 0 ? rest.splice(codeIdx, 1)[0] : '';
    const isInt = p => /^\d{1,4}$/.test(p);
    const qtyIdx = hasSep ? rest.findIndex(isInt) : rest.map(isInt).lastIndexOf(true);
    if (qtyIdx >= 0 && (rest.length > 1 || sku)) qty = rest.splice(qtyIdx, 1)[0];
    const nameParts = rest;
    const productName = nameParts.join(' ').trim();
    if (!sku && (!productName || /^\d+$/.test(productName))) errors.push(`Dòng ${i + 1}: thiếu mã sản phẩm (6 số cuối)`);
    else items.push({ sku, productName, qty, expiryDate });
  });
  return { items, errors };
}

const isBlankRow = r => !String(r.productName || '').trim() && !String(r.sku || '').trim() && !r.qty && !r.expiryDate && !r.expiryDate2;

/** Thêm dòng mới vào bảng, bỏ các dòng trống sẵn có (dòng trống mặc định khi mở bảng). */
export function appendRows(rows, newRows) {
  return [...rows.filter(r => !isBlankRow(r)), ...newRows];
}
