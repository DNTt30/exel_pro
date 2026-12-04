// Danh sách sản phẩm SM giao NV kiểm date (03/12/2026, người dùng: "SM có bảng danh sách các SP cần kiểm tra").
// Nguồn: dán từ Excel/Zalo (mỗi dòng: mã, tên tùy chọn, SL tùy chọn) hoặc tải file .xlsx/.xls/.csv/.txt,
// kể cả file CSV lịch sử của app "Barcode Scanners" ("Symbology","Code","Timestamp","Date").
import { emptyShelfItemRow } from './shelfExpiry';
import { addOrMerge, codeKey, findByCode, parsePastedItems } from './quickShelfEntry';

export const MAX_LIST_ITEMS = 500;

const unquote = s => String(s || '').trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"');
const splitCsv = line => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(c => unquote(c.replace(/,$/, ''))).filter((_, i, a) => i < a.length - 1 || a[i] !== '');

const SYMBOLOGY = /^(UPC-EAN|QR|Code ?(128|39|93)|Data ?Matrix|Interleaved|ITF|PDF417|Aztec|GS1)/i;
// Excel mở file CSV làm mã 13 số thành "8.9348E+12" (chỉ còn 6 chữ số đầu) → mã hỏng, không khôi phục được.
const SCI = /^\d(?:[.,]\d+)?E\+\d+$/i;
const cellsOf = line => (line.includes('\t') ? line.split('\t').map(unquote) : splitCsv(line));

/**
 * Dữ liệu của app Barcode Scanners: file CSV gốc (có dòng "Symbology","Code"…) hoặc các dòng copy từ Excel
 * (ô đầu là loại mã: "UPC-EAN-EAN 13", "QR"…). Chỉ lấy cột Code là số; QR/chữ bỏ; mã bị Excel đổi dạng E+12 báo lỗi.
 */
function parseScannerRows(lines) {
  const head = lines.findIndex(l => /"?Symbology"?\s*[,\t]\s*"?Code"?/i.test(l));
  const body = head >= 0 ? lines.slice(head + 1) : lines;
  const rows = body.map(cellsOf).filter(c => SYMBOLOGY.test((c[0] || '').trim()));
  if (head < 0 && rows.length === 0) return null;
  const items = [];
  let broken = 0;
  let skipped = 0;
  rows.forEach(c => {
    const code = (c[1] || '').trim();
    if (/^\d{6,14}$/.test(code)) items.push({ sku: code, productName: '', qty: '' });
    else if (SCI.test(code)) broken += 1;
    else skipped += 1;
  });
  const errors = [];
  if (broken) errors.push(`${broken} dòng có mã bị Excel đổi thành dạng 8.9348E+12 (mất số, không dùng được). Hãy tải thẳng file CSV gốc bằng nút "Tải file", đừng mở bằng Excel rồi copy.`);
  if (skipped) errors.push(`Bỏ ${skipped} mã không phải mã hàng (QR, link…).`);
  return { items, errors };
}

/** Bỏ dòng tiêu đề kiểu "Mã, Tên, SL" ở đầu file Excel/CSV. */
const isHeaderLine = l => /m[ãa]|code|sku|barcode|t[êe]n|name|s[ốo] l[ưu][ợo]ng|qty/i.test(l) && !/\d{6,}/.test(l);

/**
 * Đọc danh sách: trả { items: [{ sku, productName, qty }], errors, total }.
 * Mã trùng (khớp 6 số cuối) gộp 1 dòng, cộng SL nếu có. Tối đa 500 SP.
 */
export function parseCheckList(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
  let parsed = parseScannerRows(lines);
  if (!parsed) {
    const body = lines.filter((l, i) => l.trim() && !(i < 2 && isHeaderLine(l))).join('\n');
    parsed = parsePastedItems(body);
    // Mã dạng 8.9348E+12 (Excel làm hỏng) trong dữ liệu dán thường: báo lỗi, không nhận thành tên SP.
    const isBroken = l => l.split(/[\t;]|\s+/).some(c => SCI.test(c.trim()));
    const broken = lines.filter(isBroken).length;
    if (broken) {
      parsed = parsePastedItems(lines.filter((l, i) => l.trim() && !isBroken(l) && !(i < 2 && isHeaderLine(l))).join('\n'));
      parsed.errors = [`${broken} dòng có mã bị Excel đổi thành dạng 8.9348E+12 (mất số, không dùng được). Trong Excel chọn cột mã → Định dạng ô → Văn bản (Text), hoặc tải thẳng file CSV.`, ...parsed.errors];
    }
  }
  const merged = new Map();
  parsed.items.forEach(it => {
    const key = codeKey(it.sku) || `name:${it.productName.toLowerCase()}`;
    const old = merged.get(key);
    if (!old) merged.set(key, { sku: it.sku, productName: it.productName, qty: it.qty || '' });
    else merged.set(key, { ...old, productName: old.productName || it.productName, qty: old.qty || it.qty ? String((Number(old.qty) || 0) + (Number(it.qty) || 0)) : '' });
  });
  const items = [...merged.values()];
  const errors = [...parsed.errors];
  if (items.length > MAX_LIST_ITEMS) errors.push(`Chỉ lấy ${MAX_LIST_ITEMS} sản phẩm đầu (danh sách có ${items.length}).`);
  return { items: items.slice(0, MAX_LIST_ITEMS), errors, total: items.length };
}

/** Đọc file người dùng chọn → văn bản để parseCheckList. Excel: sheet đầu, mỗi hàng 1 dòng (ô cách bằng tab). */
export async function readCheckListFile(file) {
  if (!file) return '';
  if (file.size > 5 * 1024 * 1024) throw new Error('File quá lớn (tối đa 5MB).');
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    return rows.map(r => r.map(c => String(c ?? '').trim()).filter(Boolean).join('\t')).filter(Boolean).join('\n');
  }
  return file.text();
}

/** Thêm danh sách vào bảng date: tên theo danh sách → theo mã đã có ở CH → "SP 123456"; HSD để trống. */
export function addListToRows(rows, items, catalog = []) {
  let next = rows;
  items.forEach(it => {
    const known = it.sku ? findByCode([...next.map(r => ({ key: codeKey(r.sku), sku: r.sku, name: r.productName })), ...catalog].filter(c => c.key), it.sku) : null;
    const productName = it.productName || known?.name || (it.sku ? `SP ${codeKey(it.sku)}` : '');
    if (!productName) return;
    next = addOrMerge(next, { ...emptyShelfItemRow(), productName, sku: it.sku || '', qty: it.qty || '', expiryDate: '' }).rows;
  });
  return next;
}

/** Số dòng có tên nhưng chưa nhập hạn dùng (NV cần điền). */
export const missingExpiryCount = rows => rows.filter(r => String(r.productName || '').trim() && !r.expiryDate).length;
